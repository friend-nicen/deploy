/* 
 * 部署服务模块
 * 实现通过SSH连接服务器并执行部署操作
 */

import {NodeSSH} from 'node-ssh';
import {logger} from '../utils/logger.js';
import {config} from '../config.js';
import path from 'path';

export class DeployService {
    constructor() {
        /** @type NodeSSH */
        this.ssh = new NodeSSH();
        this.repoConfig = null;
        this.webhookData = null;
    }

    /*
     * 开始部署流程
     * @param {Object} webhookData - webhook传递的数据
     */
    async startDeploy(webhookData) {
        try {
            this.webhookData = webhookData;
            logger.info('开始部署流程');
            logger.info(`收到的webhook数据: ${JSON.stringify(webhookData)}`);

            /* 解析仓库信息 */
            const repoName = this.getRepositoryName(webhookData);
            if (!repoName) {
                throw new Error('无法从webhook数据中解析仓库信息');
            }

            /* 获取仓库配置 */
            this.repoConfig = this.getRepositoryConfig(repoName);
            if (!this.repoConfig) {
                throw new Error(`未找到仓库 ${repoName} 的配置信息`);
            }

            /* 检查分支是否需要触发部署 */
            const branch = this.getBranchName(webhookData);
            if (!this.shouldDeploy(branch)) {
                logger.info(`分支 ${branch} 不在部署列表中，跳过部署`);
                return {success: true, message: `分支 ${branch} 不需要部署`};
            }

            /* 获取分支特定配置 */
            const branchConfig = this.getBranchConfig(branch);
            if (!branchConfig) {
                throw new Error(`未找到分支 ${branch} 的配置信息`);
            }

            /* 将分支配置合并到仓库配置中 */
            this.repoConfig = {...this.repoConfig, ...branchConfig};

            logger.info(`使用分支 ${branch} 的配置进行部署`);

            /* 连接到服务器 */
            await this.connect();

            /* 检查仓库是否存在，不存在则克隆 */
            const repoExists = await this.checkRepositoryExists();
            if (!repoExists) {
                await this.cloneRepository();
            } else {
                /* 更新代码仓库 */
                await this.updateRepository();
            }

            /* 安装依赖并构建项目 */
            await this.buildProject();

            /* 部署到目标目录 */
            await this.deployToTarget();

            /* 断开SSH连接 */
            this.ssh.dispose();

            logger.info('部署流程完成');
            return {success: true, message: `分支 ${branch} 部署成功`};
        } catch (error) {
            logger.error(`部署过程出错: ${error.message}`);

            /* 确保SSH连接被关闭 */
            if (this.ssh) {
                this.ssh.dispose();
            }

            throw error;
        }
    }

    /*
     * 从webhook数据中获取仓库名称
     * @param {Object} webhookData - webhook数据
     * @return {String} 仓库名称
     */
    getRepositoryName(webhookData) {
        if (webhookData && webhookData.repository && webhookData.repository.name) {
            return webhookData.repository.name;
        }
        return null;
    }

    /*
     * 从webhook数据中获取分支名称
     * @param {Object} webhookData - webhook数据
     * @return {String} 分支名称
     */
    getBranchName(webhookData) {
        if (webhookData && webhookData.ref) {
            // refs/heads/master -> master
            return webhookData.ref.replace('refs/heads/', '');
        }
        return null;
    }

    /*
     * 获取仓库配置
     * @param {String} repoName - 仓库全名
     * @return {Object} 仓库配置
     */
    getRepositoryConfig(repoName) {
        if (config.repositories && config.repositories[repoName]) {
            return config.repositories[repoName];
        }
        return null;
    }

    /*
     * 检查是否应该部署该分支
     * @param {String} branch - 分支名称
     * @return {Boolean} 是否应该部署
     */
    shouldDeploy(branch) {
        if (!branch || !this.repoConfig || !this.repoConfig.branches) {
            return false;
        }

        // 检查分支是否在配置中
        return Object.keys(this.repoConfig.branches).includes(branch);
    }

    /*
     * 获取分支特定的配置
     * @param {String} branch - 分支名称
     * @return {Object} 分支配置
     */
    getBranchConfig(branch) {
        if (!branch || !this.repoConfig || !this.repoConfig.branches) {
            return null;
        }

        // 优先使用分支特定配置，如果没有则使用默认配置
        if (this.repoConfig.branches[branch]) {
            return this.repoConfig.branches[branch];
        } else if (this.repoConfig.branches['default']) {
            return this.repoConfig.branches['default'];
        }

        return null;
    }

    /*
     * 连接到服务器
     */
    async connect() {
        try {
            /* 获取SSH配置，优先使用仓库特定配置，否则使用默认配置 */
            const sshConfig = this.repoConfig.ssh;

            logger.info(`正在连接到服务器: ${sshConfig.host}`);

            await this.ssh.connect({
                host: sshConfig.host,
                port: sshConfig.port,
                username: sshConfig.username,
                privateKeyPath: sshConfig.privateKeyPath,
            });

            this.ssh.connection.on('error', (err) => {
                logger.error('SSH 客户端错误:' + err.message);
                this.ssh.connection.end(); // 关闭连接
            });

            logger.info('SSH连接成功');
        } catch (error) {
            logger.error(`SSH连接失败: ${error.message}`);
            throw new Error(`无法连接到服务器: ${error.message}`);
        }
    }

    /*
     * 检查仓库目录是否存在且已初始化git
     * @return {Boolean} 仓库是否存在且已初始化
     */
    async checkRepositoryExists() {
        try {
            const repoPath = this.repoConfig.deploy.repoPath;
            logger.info(`检查仓库目录是否存在: ${repoPath}`);

            /* 检查目录是否存在 */
            const dirExistsResult = await this.ssh.execCommand(`[ -d "${repoPath}" ] && echo "true" || echo "false"`);
            const dirExists = dirExistsResult.stdout.trim() === 'true';

            if (!dirExists) {
                logger.info(`仓库目录不存在: ${repoPath}`);
                return false;
            }

            /* 检查是否已初始化git */
            const gitInitResult = await this.ssh.execCommand(`[ -d "${repoPath}/.git" ] && echo "true" || echo "false"`, {
                cwd: repoPath
            });
            const gitInit = gitInitResult.stdout.trim() === 'true';

            if (!gitInit) {
                logger.info(`仓库目录存在但未初始化git: ${repoPath}`);
                return false;
            }

            logger.info(`仓库目录存在且已初始化git: ${repoPath}`);
            return true;
        } catch (error) {
            logger.error(`检查仓库目录失败: ${error.message}`);
            return false;
        }
    }

    /*
     * 克隆仓库
     */
    async cloneRepository() {
        try {
            const repoPath = this.repoConfig.deploy.repoPath;
            const cloneUrl = this.repoConfig.cloneUrl || this.webhookData.repository.clone_url;

            logger.info(`克隆仓库: ${cloneUrl} -> ${repoPath}`);

            /* 确保父目录存在 */
            const parentDir = path.dirname(repoPath);
            await this.ssh.execCommand(`mkdir -p "${parentDir}"`);

            /* 克隆仓库 */
            const result = await this.ssh.execCommand(`git clone ${cloneUrl} "${repoPath}"`, {
                onStdout: (chunk) => {
                    logger.info(`Git输出: ${chunk.toString('utf8')}`);
                },
                onStderr: (chunk) => {
                    logger.error(`Git错误: ${chunk.toString('utf8')}`);
                }
            });

            if (result.code !== 0) {
                throw new Error(`Git克隆失败: ${result.stderr}`);
            }

            /* 切换到指定分支 */
            const branch = this.getBranchName(this.webhookData);
            if (branch) {
                const checkoutResult = await this.ssh.execCommand(`git checkout ${branch}`, {
                    cwd: repoPath,
                    onStdout: (chunk) => {
                        logger.info(`Git输出: ${chunk.toString('utf8')}`);
                    },
                    onStderr: (chunk) => {
                        logger.error(`Git错误: ${chunk.toString('utf8')}`);
                    }
                });

                if (checkoutResult.code !== 0) {
                    logger.warn(`切换到分支 ${branch} 失败: ${checkoutResult.stderr}`);
                }
            }

            logger.info('仓库克隆成功');
        } catch (error) {
            logger.error(`克隆仓库失败: ${error.message}`);
            throw new Error(`无法克隆仓库: ${error.message}`);
        }
    }

    /*
     * 更新代码仓库
     * 使用git fetch和reset --hard FETCH_HEAD忽略冲突，强制更新
     */
    async updateRepository() {
        try {
            const repoPath = this.repoConfig.deploy.repoPath;
            const branch = this.getBranchName(this.webhookData);

            logger.info(`正在更新代码仓库: ${repoPath}, 分支: ${branch}`);

            /* 切换到仓库目录并执行git fetch */
            let result = await this.ssh.execCommand('git fetch', {
                cwd: repoPath,
                onStdout: (chunk) => {
                    logger.info(`Git输出: ${chunk.toString('utf8')}`);
                },
                onStderr: (chunk) => {
                    logger.error(`Git错误: ${chunk.toString('utf8')}`);
                }
            });

            if (result.code !== 0) {
                throw new Error(`Git fetch失败: ${result.stderr}`);
            }

            /* 切换到指定分支 */
            if (branch) {
                result = await this.ssh.execCommand(`git checkout ${branch}`, {
                    cwd: repoPath,
                    onStdout: (chunk) => {
                        logger.info(`Git输出: ${chunk.toString('utf8')}`);
                    },
                    onStderr: (chunk) => {
                        logger.error(`Git错误: ${chunk.toString('utf8')}`);
                    }
                });

                if (result.code !== 0) {
                    logger.warn(`切换到分支 ${branch} 失败: ${result.stderr}`);
                }
            }

            /* 强制重置到FETCH_HEAD，忽略所有冲突 */
            result = await this.ssh.execCommand('git reset --hard FETCH_HEAD', {
                cwd: repoPath,
                onStdout: (chunk) => {
                    logger.info(`Git输出: ${chunk.toString('utf8')}`);
                },
                onStderr: (chunk) => {
                    logger.error(`Git错误: ${chunk.toString('utf8')}`);
                }
            });

            if (result.code !== 0) {
                throw new Error(`Git reset失败: ${result.stderr}`);
            }

            logger.info('代码仓库强制更新成功');
        } catch (error) {
            logger.error(`更新代码仓库失败: ${error.message}`);
            throw new Error(`无法更新代码仓库: ${error.message}`);
        }
    }

    /*
     * 构建项目
     */
    async buildProject() {
        try {
            const repoPath = this.repoConfig.deploy.repoPath;
            const buildCommands = this.repoConfig.deploy.buildCommands;

            logger.info(`开始构建项目: ${repoPath}`);

            /* 执行构建命令 */
            for (const command of buildCommands) {
                logger.info(`执行命令: ${command}`);

                const result = await this.ssh.execCommand(command, {
                    cwd: repoPath,
                    onStdout: (chunk) => {
                        logger.info(`构建输出: ${chunk.toString('utf8')}`);
                    },
                    onStderr: (chunk) => {
                        logger.error(`构建错误: ${chunk.toString('utf8')}`);
                    }
                });

                if (result.code !== 0) {
                    throw new Error(`构建命令失败: ${command}, 错误: ${result.stderr}`);
                }
            }

            logger.info('项目构建成功');
        } catch (error) {
            logger.error(`构建项目失败: ${error.message}`);
            throw new Error(`构建项目失败: ${error.message}`);
        }
    }

    /*
     * 部署到目标目录
     */
    async deployToTarget() {

        try {

            const repoPath = this.repoConfig.deploy.repoPath;
            const filesToCopy = this.repoConfig.deploy.filesToCopy;

            /* 复制文件到目标目录 */
            for (const file of filesToCopy) {

                /* 使用Unix路径分隔符 */
                const sourcePath = `${repoPath}${file.source}`;
                const targetPath = file.target;

                logger.info(`复制: ${sourcePath} -> ${targetPath}`);

                /* 确保目标目录存在 */
                const targetDir = targetPath.substring(0, targetPath.lastIndexOf('/'));
                await this.ssh.execCommand(`mkdir -p "${targetDir}"`);

                /* Linux/Unix 环境 */
                if (targetPath.endsWith('/')) {
                    /* 如果是目录，使用 rsync 命令 */
                    await this.ssh.execCommand(`rsync -av "${sourcePath}/" "${targetPath}"`);
                } else {
                    // 如果是文件，直接复制
                    await this.ssh.execCommand(`cp "${sourcePath}" "${targetPath}"`);
                }
            }

            logger.info('文件部署完成');

        } catch (error) {
            logger.error(`部署到目标目录失败: ${error.message}`);
            throw new Error(`部署到目标目录失败: ${error.message}`);
        }
    }
}