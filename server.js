const express = require('express');
const path = require('path');
const fs = require('fs');
const cors = require('cors');

const app = express();
const PORT = 3000;

// 中间件
app.use(cors());
app.use(express.json());
app.use(express.static('.'));

// 获取目录内容
app.get('/api/files', (req, res) => {
    const dirPath = req.query.path;
    
    if (!dirPath) {
        return res.status(400).json({ error: '路径参数是必需的' });
    }

    console.log('请求路径:', dirPath);

    try {
        // 检查路径是否存在
        if (!fs.existsSync(dirPath)) {
            console.log('路径不存在:', dirPath);
            return res.status(404).json({ error: '路径不存在: ' + dirPath });
        }

        // 检查是否为目录
        const stats = fs.statSync(dirPath);
        if (!stats.isDirectory()) {
            console.log('不是目录:', dirPath);
            return res.status(400).json({ error: '指定路径不是目录: ' + dirPath });
        }

        // 读取目录内容
        const items = fs.readdirSync(dirPath);
        console.log('找到项目数量:', items.length);
        const fileList = [];

        items.forEach(item => {
            const itemPath = path.join(dirPath, item);
            try {
                const itemStats = fs.statSync(itemPath);
                const isDirectory = itemStats.isDirectory();
                
                const fileSize = isDirectory ? '' : formatFileSize(itemStats.size);
                console.log(`文件: ${item}, 类型: ${isDirectory ? 'folder' : 'file'}, 原始大小: ${itemStats.size}, 格式化后: ${fileSize}`);
                
                fileList.push({
                    name: item,
                    type: isDirectory ? 'folder' : 'file',
                    size: fileSize,
                    extension: isDirectory ? '' : path.extname(item).toLowerCase().substring(1),
                    path: itemPath,
                    modified: itemStats.mtime.toISOString()
                });
            } catch (err) {
                console.error(`无法读取文件 ${itemPath}:`, err.message);
                // 仍然添加文件，但标记为无法访问
                fileList.push({
                    name: item,
                    type: 'file',
                    size: '无法访问',
                    extension: path.extname(item).toLowerCase().substring(1),
                    path: itemPath,
                    modified: new Date().toISOString(),
                    error: true
                });
            }
        });

        // 按类型和名称排序（文件夹在前）
        fileList.sort((a, b) => {
            if (a.type !== b.type) {
                return a.type === 'folder' ? -1 : 1;
            }
            return a.name.localeCompare(b.name);
        });

        console.log('成功返回文件列表，项目数量:', fileList.length);
        res.json({
            path: dirPath,
            items: fileList
        });

    } catch (error) {
        console.error('读取目录时出错:', error);
        res.status(500).json({ error: '读取目录时出错: ' + error.message });
    }
});

// 下载文件
app.get('/api/download', (req, res) => {
    const filePath = req.query.path;
    
    if (!filePath) {
        return res.status(400).json({ error: '文件路径是必需的' });
    }

    try {
        // 检查文件是否存在
        if (!fs.existsSync(filePath)) {
            return res.status(404).json({ error: '文件不存在' });
        }

        // 检查是否为文件
        const stats = fs.statSync(filePath);
        if (!stats.isFile()) {
            return res.status(400).json({ error: '指定路径不是文件' });
        }

        // 设置响应头
        const fileName = path.basename(filePath);
        res.setHeader('Content-Disposition', `attachment; filename="${encodeURIComponent(fileName)}"`);
        res.setHeader('Content-Type', 'application/octet-stream');
        res.setHeader('Content-Length', stats.size);

        // 创建文件流并发送
        const fileStream = fs.createReadStream(filePath);
        fileStream.pipe(res);

    } catch (error) {
        console.error('下载文件时出错:', error);
        res.status(500).json({ error: '下载文件时出错: ' + error.message });
    }
});

// 打开文件（返回文件内容或二进制数据）
app.get('/api/view', (req, res) => {
    const filePath = req.query.path;
    
    if (!filePath) {
        return res.status(400).json({ error: '文件路径是必需的' });
    }

    try {
        // 检查文件是否存在
        if (!fs.existsSync(filePath)) {
            return res.status(404).json({ error: '文件不存在' });
        }

        // 检查是否为文件
        const stats = fs.statSync(filePath);
        if (!stats.isFile()) {
            return res.status(400).json({ error: '指定路径不是文件' });
        }

        const extension = path.extname(filePath).toLowerCase();
        const fileName = path.basename(filePath);
        
        // 定义可预览的文本文件类型
        const textExtensions = [
            '.txt', '.log', '.md', '.json', '.xml', '.html', '.htm', '.css', '.js', 
            '.py', '.java', '.cpp', '.c', '.h', '.cs', '.php', '.sql', '.bat', '.sh',
            '.ini', '.cfg', '.conf', '.csv', '.tsv', '.yml', '.yaml', '.toml'
        ];

        // 定义图片文件类型
        const imageExtensions = [
            '.jpg', '.jpeg', '.png', '.gif', '.bmp', '.webp', '.svg', '.ico', '.tiff', '.tif'
        ];

        // 定义媒体文件类型
        const mediaExtensions = [
            '.mp4', '.avi', '.mov', '.wmv', '.flv', '.webm', '.mkv', '.m4v', '.3gp',
            '.mp3', '.wav', '.flac', '.aac', '.ogg', '.wma', '.m4a', '.opus'
        ];

        // 定义文档文件类型
        const documentExtensions = ['.pdf'];

        // 检查文件大小限制
        let maxSize = 5 * 1024 * 1024; // 默认5MB
        
        if (imageExtensions.includes(extension)) {
            maxSize = 50 * 1024 * 1024; // 图片文件50MB
        } else if (mediaExtensions.includes(extension)) {
            maxSize = 100 * 1024 * 1024; // 媒体文件100MB
        } else if (documentExtensions.includes(extension)) {
            maxSize = 20 * 1024 * 1024; // 文档文件20MB
        }

        if (stats.size > maxSize) {
            return res.status(413).json({ 
                error: `文件太大，无法预览（超过${formatFileSize(maxSize)}）` 
            });
        }

        // 如果是文本文件，返回JSON格式的内容
        if (textExtensions.includes(extension)) {
            try {
                const content = fs.readFileSync(filePath, 'utf8');
                res.json({
                    name: fileName,
                    content: content,
                    extension: extension.substring(1),
                    size: formatFileSize(stats.size),
                    modified: stats.mtime.toISOString()
                });
            } catch (readError) {
                if (readError.code === 'ENOENT') {
                    return res.status(404).json({ error: '文件不存在或无法访问' });
                } else if (readError.code === 'EACCES') {
                    return res.status(403).json({ error: '没有权限读取此文件' });
                } else {
                    return res.status(500).json({ error: '文件读取失败，可能包含无效字符或已损坏' });
                }
            }
        } else {
            // 对于二进制文件（图片、视频、音频、PDF等），直接返回文件流
            try {
                // 设置适当的Content-Type
                let contentType = 'application/octet-stream';
                
                if (imageExtensions.includes(extension)) {
                    if (extension === '.jpg' || extension === '.jpeg') contentType = 'image/jpeg';
                    else if (extension === '.png') contentType = 'image/png';
                    else if (extension === '.gif') contentType = 'image/gif';
                    else if (extension === '.bmp') contentType = 'image/bmp';
                    else if (extension === '.webp') contentType = 'image/webp';
                    else if (extension === '.svg') contentType = 'image/svg+xml';
                    else if (extension === '.ico') contentType = 'image/x-icon';
                    else if (extension === '.tiff' || extension === '.tif') contentType = 'image/tiff';
                } else if (mediaExtensions.includes(extension)) {
                    if (['.mp4', '.m4v'].includes(extension)) contentType = 'video/mp4';
                    else if (extension === '.avi') contentType = 'video/x-msvideo';
                    else if (extension === '.mov') contentType = 'video/quicktime';
                    else if (extension === '.wmv') contentType = 'video/x-ms-wmv';
                    else if (extension === '.flv') contentType = 'video/x-flv';
                    else if (extension === '.webm') contentType = 'video/webm';
                    else if (extension === '.mkv') contentType = 'video/x-matroska';
                    else if (extension === '.3gp') contentType = 'video/3gpp';
                    else if (['.mp3', '.m4a'].includes(extension)) contentType = 'audio/mpeg';
                    else if (extension === '.wav') contentType = 'audio/wav';
                    else if (extension === '.flac') contentType = 'audio/flac';
                    else if (extension === '.aac') contentType = 'audio/aac';
                    else if (extension === '.ogg') contentType = 'audio/ogg';
                    else if (extension === '.wma') contentType = 'audio/x-ms-wma';
                    else if (extension === '.opus') contentType = 'audio/opus';
                } else if (documentExtensions.includes(extension)) {
                    if (extension === '.pdf') contentType = 'application/pdf';
                }

                res.setHeader('Content-Type', contentType);
                res.setHeader('Content-Length', stats.size);
                res.setHeader('Cache-Control', 'public, max-age=3600'); // 缓存1小时
                
                // 创建文件流并发送
                const fileStream = fs.createReadStream(filePath);
                fileStream.pipe(res);
                
            } catch (streamError) {
                console.error('创建文件流时出错:', streamError);
                res.status(500).json({ error: '无法读取文件内容' });
            }
        }

    } catch (error) {
        console.error('读取文件时出错:', error);
        res.status(500).json({ error: '读取文件时出错: ' + error.message });
    }
});

// 删除文件或文件夹
app.post('/api/delete', (req, res) => {
    const filePath = req.query.path;
    
    if (!filePath) {
        return res.status(400).json({ error: '路径是必需的' });
    }

    console.log('删除请求:', filePath);

    try {
        // 检查路径是否存在
        if (!fs.existsSync(filePath)) {
            console.log('路径不存在:', filePath);
            return res.status(404).json({ error: '路径不存在: ' + filePath });
        }

        // 获取文件/文件夹信息
        const stats = fs.statSync(filePath);
        
        if (stats.isFile()) {
            // 删除文件
            fs.unlinkSync(filePath);
            console.log('文件删除成功:', filePath);
            res.json({ message: '文件删除成功' });
        } else if (stats.isDirectory()) {
            // 删除文件夹（递归删除）
            deleteFolderRecursive(filePath);
            console.log('文件夹删除成功:', filePath);
            res.json({ message: '文件夹删除成功' });
        } else {
            console.log('不是文件或文件夹:', filePath);
            return res.status(400).json({ error: '指定路径不是文件或文件夹: ' + filePath });
        }

    } catch (error) {
        console.error('删除时出错:', error);
        res.status(500).json({ error: '删除时出错: ' + error.message });
    }
});

// 递归删除文件夹
function deleteFolderRecursive(folderPath) {
    if (fs.existsSync(folderPath)) {
        fs.readdirSync(folderPath).forEach((file) => {
            const curPath = path.join(folderPath, file);
            if (fs.lstatSync(curPath).isDirectory()) {
                // 递归删除子文件夹
                deleteFolderRecursive(curPath);
            } else {
                // 删除文件
                fs.unlinkSync(curPath);
            }
        });
        // 删除空文件夹
        fs.rmdirSync(folderPath);
    }
}

// 获取系统信息
app.get('/api/system', (req, res) => {
    try {
        const os = require('os');
        const homeDir = os.homedir();
        
        res.json({
            homeDir: homeDir,
            platform: os.platform(),
            arch: os.arch(),
            hostname: os.hostname(),
            username: os.userInfo().username
        });
    } catch (error) {
        res.status(500).json({ error: '获取系统信息时出错: ' + error.message });
    }
});

// 格式化文件大小
function formatFileSize(bytes) {
    // 处理无效输入
    if (bytes === null || bytes === undefined || isNaN(bytes)) {
        return '未知';
    }
    
    // 处理0字节
    if (bytes === 0) {
        return '0 B';
    }
    
    // 确保bytes是数字
    const numBytes = Number(bytes);
    if (isNaN(numBytes) || numBytes < 0) {
        return '未知';
    }
    
    const k = 1024;
    const sizes = ['B', 'KB', 'MB', 'GB', 'TB'];
    const i = Math.floor(Math.log(numBytes) / Math.log(k));
    
    // 确保索引在有效范围内
    if (i < 0 || i >= sizes.length) {
        return '未知';
    }
    
    const size = parseFloat((numBytes / Math.pow(k, i)).toFixed(1));
    return size + ' ' + sizes[i];
}

// 启动服务器
app.listen(PORT, () => {
    console.log(`文件浏览器服务器运行在 http://localhost:${PORT}`);
    console.log(`请打开浏览器访问 http://localhost:${PORT}/index.html`);
});

module.exports = app; 