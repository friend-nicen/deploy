# 自动部署系统

基于Node.js的自动部署系统，通过webhook触发，使用SSH连接服务器执行部署操作。

## 功能特点

- 通过webhook接收代码仓库更新通知
- 支持多仓库配置，每个仓库可以有独立的部署设置
- 支持针对不同分支的不同部署配置
- 使用SSH连接远程服务器
- 自动拉取最新代码，强制更新忽略冲突
- 自动检测仓库是否存在，不存在则自动克隆
- 安装依赖并构建项目
- 部署到指定目录，自动删除旧版本文件
- 针对Linux/Unix服务器环境优化
- 任务队列系统，确保部署任务按顺序执行
- 提供队列状态查询API
- 完整的日志记录

## 安装

```bash
# 安装依赖
npm install
```

## 配置

编辑 `src/config.js` 文件，设置以下配置项：

```javascript
export const config = {
    /* 服务器配置 */
    server: {
        port: 3000
    },
    /* 仓库配置 */
    repositories: {
        /* 仓库名称，用于匹配webhook的数据，匹配到指定名称的仓库后触发任务 */
        'admin': {

            /* 克隆URL */
            cloneUrl: 'https://codeup.aliyun.com/admin.git',

            /* 服务器SSH连接配置 */
            ssh: {
                host: "114.114.114.114",
                port: 22,
                username: "root",
                privateKeyPath: "./user.pem",
            },

            /* 分支配置 */
            branches: {
                /* 指定名称的分支，如果是指定仓库的指定分支，才触发任务 */
                'master': {
                    /* 部署配置 */
                    deploy: {

                        /* 拉取代码仓库到哪个路径 - 可以为不同分支设置不同目录 */
                        repoPath: '/www/wwwroot/diy',

                        /* 构建命令 */
                        buildCommands: [
                            'npm i -D',
                            'npm run build'
                        ],

                        /* 部署后需要复制的文件/目录 */
                        filesToCopy: [
                            /* 复制仓库目录内，指定的文件或目录到指定目录 */ 
                            {source: '/dist/admin/', target: '/www/wwwroot/diy/admin'},
                        ]
                    }
                }
            }
        }
    }
};
```