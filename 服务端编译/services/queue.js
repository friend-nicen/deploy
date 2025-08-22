/* 
 * 任务队列服务
 * 实现任务的队列化处理，确保任务按顺序执行
 */

import { logger } from '../utils/logger.js';

export class QueueService {
    constructor() {
        this.queue = [];
        this.isProcessing = false;
    }

    /**
     * 添加任务到队列
     * @param {Function} task - 任务函数，必须返回Promise
     * @param {Object} data - 任务数据
     * @returns {Promise} - 返回一个Promise，当任务完成时resolve
     */
    addTask(task, data) {
        return new Promise((resolve, reject) => {
            // 创建任务对象
            const taskObj = {
                task,
                data,
                resolve,
                reject,
                timestamp: new Date().toISOString()
            };

            // 添加到队列
            this.queue.push(taskObj);
            logger.info(`任务已添加到队列，当前队列长度: ${this.queue.length}`);

            // 如果队列没有在处理中，开始处理
            if (!this.isProcessing) {
                this.processQueue();
            }
        });
    }

    /**
     * 处理队列中的任务
     * @private
     */
    async processQueue() {
        // 如果队列为空或已经在处理中，则返回
        if (this.queue.length === 0 || this.isProcessing) {
            return;
        }

        // 设置处理中状态
        this.isProcessing = true;

        // 获取队列中的第一个任务
        const taskObj = this.queue[0];
        logger.info(`开始处理队列中的任务，剩余任务数: ${this.queue.length}`);

        try {
            // 执行任务
            const result = await taskObj.task(taskObj.data);
            
            // 任务成功完成
            taskObj.resolve(result);
            logger.info(`任务执行成功`);
        } catch (error) {
            // 任务执行失败
            taskObj.reject(error);
            logger.error(`任务执行失败: ${error.message}`);
        } finally {
            // 从队列中移除已处理的任务
            this.queue.shift();
            
            // 重置处理状态
            this.isProcessing = false;
            
            // 如果队列中还有任务，继续处理
            if (this.queue.length > 0) {
                this.processQueue();
            } else {
                logger.info('队列中的所有任务已处理完成');
            }
        }
    }

    /**
     * 获取当前队列状态
     * @returns {Object} - 队列状态信息
     */
    getStatus() {
        return {
            queueLength: this.queue.length,
            isProcessing: this.isProcessing,
            tasks: this.queue.map((task, index) => ({
                index,
                timestamp: task.timestamp,
                data: task.data ? JSON.stringify(task.data).substring(0, 100) + '...' : 'No data'
            }))
        };
    }
}

// 创建单例实例
const queueService = new QueueService();
export default queueService;