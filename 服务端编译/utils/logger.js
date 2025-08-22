/* 
 * 日志工具模块
 * 使用winston记录系统运行日志
 */

import winston from 'winston';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

/* 获取当前文件的目录路径 */
const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

/* 创建日志目录 */
const logDir = path.join(__dirname, '../logs');
if (!fs.existsSync(logDir)) {
  fs.mkdirSync(logDir, { recursive: true });
}

/* 配置日志格式 */
const logFormat = winston.format.combine(
  winston.format.timestamp({ format: 'YYYY-MM-DD HH:mm:ss' }),
  winston.format.printf(({ timestamp, level, message }) => {
    return `[${timestamp}] [${level.toUpperCase()}]: ${message}`;
  })
);

/* 创建日志记录器 */
export const logger = winston.createLogger({
  level: 'info',
  format: logFormat,
  transports: [
    /* 控制台输出 */
    new winston.transports.Console(),
    
    /* 记录所有日志 */
    new winston.transports.File({ 
      filename: path.join(logDir, 'all.log')
    }),
    
    /* 单独记录错误日志 */
    new winston.transports.File({ 
      filename: path.join(logDir, 'error.log'), 
      level: 'error' 
    }),
    
    /* 单独记录部署日志 */
    new winston.transports.File({ 
      filename: path.join(logDir, 'deploy.log'),
      level: 'info'
    })
  ]
});

/* Hono中间件，用于记录HTTP请求日志 */
export const loggerMiddleware = async (c, next) => {
  const start = Date.now();
  await next();
  const ms = Date.now() - start;
  logger.info(`${c.req.method} ${c.req.url} - ${c.res.status} - ${ms}ms`);
};