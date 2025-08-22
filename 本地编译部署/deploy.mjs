import {NodeSSH} from "node-ssh";
import * as fs from "fs";
import path from 'path';

const sshConfig = {
    host: "12.0.0.1",
    port: 22,
    username: "root",
    privateKeyPath: "api.pem",
};

/* 部署后需要复制的文件/目录 */
const deploy = [
    {
        source: './dist/admin',
        target: '/www/wwwroot/diy/admin/'
    },
    {
        source: './dist/index.html',
        target: '/www/wwwroot/diy/index.html'
    }
]

/**
 * 上传部署
 * @return {Promise<void>}
 */
const main = async () => {

    const ssh = new NodeSSH();

    try {

        await ssh.connect({
            host: sshConfig.host,
            port: sshConfig.port,
            username: sshConfig.username,
            privateKeyPath: sshConfig.privateKeyPath,
        });

        /* 复制文件到目标目录 */
        for (const file of deploy) {

            console.info(`准备复制: ${file.source} -> ${file.target}`);

            /* 检查目标目录是否存在，如果存在则删除 */
            if ((await ssh.execCommand(`if [ -d "${file.target}" ]; then echo "exists"; else echo "not_exists"; fi`)).stdout.trim() === 'exists') {
                await ssh.execCommand(`rm -rf "${file.target}"`);
                console.info(`删除目标目录: ${file.target}`);
            }

            /* 检查本地文件是否存在 */
            if (!fs.existsSync(file.source)) {
                console.error(`本地文件不存在: ${file.source}`);
                continue;
            }

            /* 确保目标目录存在 */
            const targetDir = path.dirname(file.target);

            /* 创建 */
            await ssh.execCommand(`mkdir -p "${targetDir}"`);

            console.info(`正在上传: ${file.target}`);

            /* 判断是文件还是目录 */
            if (file.target.endsWith('/')) {

                /* 如果是目录，使用 putDirectory 方法上传 */
                await ssh.putDirectory(file.source, file.target, {
                    recursive: true, // 递归上传
                    concurrency: 10, // 并发数
                    validate: (filePath) => {
                        /* 排除 macOS 的 .DS_Store 文件 */
                        return filePath !== path.join(file.source, '.DS_Store');
                    }
                })

            } else {
                /* 如果是文件，使用 putFile 方法上传 */
                await ssh.putFile(file.source, file.target);
            }

            console.info(`上传成功: ${file.target}`);
        }

    } catch (e) {
        console.error('部署失败：' + e.message);
    } finally {
        ssh.dispose(); // 断开连接
    }
};


main();