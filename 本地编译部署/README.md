# 本地编译部署

通过NodeSsh实现项目编译完成，自动上传项目文件到服务器指定路径

## 使用方法

1. 在项目目录内创建vite目录

2. 复制deploy.mjs脚本到vite目录

3. 修改package.json，新增如下命令：

```json
{
  "scripts": {
    "deploy": "vite build && node vite/deploy.mjs"
  }
}
```

> vite build 可以替换成任意编译名称，上述命令代表编译完成后自动运行deploy脚本

# 修改脚本

***本着安全的前提，连接SSH所用的账号最好限制其文件目录权限（仅能访问部署的目录和文件）***

```javascript

/* 修改为服务器的SSH配置 */
const sshConfig = {
    host: "12.0.0.1",
    port: 22,
    username: "root",
    privateKeyPath: "api.pem",
};

/* 部署后需要复制的文件/目录 */
/* source：本地文件或目录路径 */
/* target：上传到服务器（目录后面必须加/，不加/会导致上级目录被删除） */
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
```

