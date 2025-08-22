/* 
 * 自动部署系统入口文件
 * 通过webhook触发，使用SSH连接服务器执行部署操作
 */

import {serve} from '@hono/node-server';
import {Hono} from 'hono';
import {DeployService} from './services/deploy.js';
import {logger, loggerMiddleware} from './utils/logger.js';
import {config} from './config.js';
import queueService from './services/queue.js';

/* 创建Hono应用实例 */
const app = new Hono();

/* 使用日志中间件 */
app.use('*', loggerMiddleware);

/* 健康检查接口 */
app.get('/', (c) => {
    return c.json({status: 'ok', message: 'Auto Deploy Service is running'});
});

/* 队列状态查询接口 */
app.get('/queue', (c) => {
    const status = queueService.getStatus();
    return c.json({
        status: 'success',
        queueStatus: status
    });
});

/* webhook接收接口 */
app.post('/webhook', async (c) => {
    try {
        const body = await c.req.json();

        /* 将部署任务添加到队列 */
        logger.info('收到webhook请求，添加到部署队列');
        
        /* 将任务添加到队列 */
        queueService.addTask(async (webhookData) => {
            const deployService = new DeployService();
            return await deployService.startDeploy(webhookData);
        }, body).catch(error => {
            logger.error(`部署队列处理出错: ${error.message}`);
        });

        return c.json({
            status: 'success', 
            message: '部署任务已添加到队列',
            queueStatus: queueService.getStatus()
        });
    } catch (error) {
        logger.error(`处理webhook请求出错: ${error.message}`);
        return c.json({status: 'error', message: error.message}, 500);
    }
});

/* 启动服务器 */
serve({
    fetch: app.fetch,
    port: config.server.port
});

logger.info(`服务已启动，监听端口: ${config.server.port}`);