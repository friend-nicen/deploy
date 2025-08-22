/* 
 * 配置文件
 * 包含服务器配置、SSH连接信息和部署路径等
 */

export const config = {
    /* 服务器配置 */
    server: {
        port: 3000
    },
    /* 仓库配置 */
    repositories: {
        /* 示例仓库配置 */
        'admin': {

            /* 克隆URL */
            cloneUrl: 'https://codeup.aliyun.com/admin.git',

            /* SSH连接配置 */
            ssh: {
                host: "114.114.114.114",
                port: 22,
                username: "root",
                privateKeyPath: "./user.pem",
            },

            /* 分支配置 */
            branches: {
                /* master分支配置 */
                'master': {
                    /* 部署配置 */
                    deploy: {

                        /* 代码仓库路径 - 可以为不同分支设置不同目录 */
                        repoPath: '/www/wwwroot/diy',

                        /* 构建命令 */
                        buildCommands: [
                            'npm i -D',
                            'npm run build'
                        ],

                        /* 部署后需要复制的文件/目录 */
                        filesToCopy: [
                            {source: '/dist/admin/', target: '/www/wwwroot/diy/admin'},
                        ]
                    }
                }
            }
        }
    }
};