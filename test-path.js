// 测试路径解析逻辑
const testPath = 'F:\\AIProgram\\ImageViewer-20250707\\packages\\OpenCvSharp4.runtime.win.4.11.0.20250507\\runtimes\\win-x64\\native\\';

console.log('原始路径:', testPath);

// 测试修复后的路径解析逻辑
let pathParts = [];
if (testPath.includes(':\\')) {
    // 处理Windows路径格式
    const driveMatch = testPath.match(/^([A-Za-z]:\\)/);
    console.log('驱动器匹配:', driveMatch);
    
    if (driveMatch) {
        const drive = driveMatch[1].replace('\\', ''); // 移除末尾的反斜杠
        pathParts.push(drive);
        console.log('驱动器:', drive);
        
        // 获取驱动器后的路径部分
        const remainingPath = testPath.substring(driveMatch[1].length);
        console.log('剩余路径:', remainingPath);
        
        if (remainingPath) {
            const remainingParts = remainingPath.split('\\').filter(part => part.length > 0);
            pathParts = pathParts.concat(remainingParts);
        }
    }
} else {
    // 处理其他格式的路径
    pathParts = testPath.split('\\').filter(part => part.length > 0);
}

console.log('最终路径解析结果:', pathParts);

// 测试路径构建
let currentPath = '';
pathParts.forEach((part, index) => {
    if (index === 0) {
        // 第一个部分是驱动器，检查是否已经包含冒号
        if (part.includes(':')) {
            currentPath = part + '\\';
        } else {
            currentPath = part + ':\\';
        }
    } else {
        // 其他部分直接添加到路径
        currentPath += part + '\\';
    }
    
    console.log(`面包屑项 ${index}: ${part} -> ${currentPath}`);
});

console.log('最终构建的路径:', currentPath); 