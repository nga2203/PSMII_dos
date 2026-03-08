const fs = require('fs');
const path = require('path');
const mammoth = require('mammoth');
const { marked } = require('marked');
const pdf = require('pdf-parse');

const DOCUMENTS_DIR = path.join(__dirname, '../documents');
const PUBLIC_DIR = path.join(__dirname, '../public');

async function scanDirectory(dir, baseDir = dir) {
  const files = [];
  const items = fs.readdirSync(dir);

  for (const item of items) {
    const fullPath = path.join(dir, item);
    const stat = fs.statSync(fullPath);
    const relativePath = path.relative(baseDir, fullPath);

    if (stat.isDirectory()) {
      files.push(...await scanDirectory(fullPath, baseDir));
    } else if (stat.isFile()) {
      const ext = path.extname(item).toLowerCase();
      if (['.md', '.doc', '.docx', '.pdf'].includes(ext)) {
        files.push(relativePath);
      }
    }
  }

  return files;
}

async function convertDocxToHtml(filePath) {
  const buffer = fs.readFileSync(filePath);
  const result = await mammoth.convertToHtml({ buffer });
  return result.value;
}

function convertMarkdownToHtml(content) {
  return marked.parse(content);
}

async function convertPdfToHtml(filePath) {
  const dataBuffer = fs.readFileSync(filePath);
  const data = await pdf(dataBuffer);
  const text = data.text;
  const htmlContent = text
    .split('\n')
    .map(line => {
      line = line.trim();
      if (!line) return '<br>';
      return `<p>${line.replace(/</g, '&lt;').replace(/>/g, '&gt;')}</p>`;
    })
    .join('\n');
  return htmlContent;
}

function createHtmlPage(title, content, relativePath) {
  const depth = relativePath.split(path.sep).length - 1;
  const homeLink = depth > 0 ? '../'.repeat(depth) + 'index.html' : 'index.html';
  
  return `<!DOCTYPE html>
<html lang="vi">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1.0">
<title>${title}</title>
<style>
* {
  margin: 0;
  padding: 0;
  box-sizing: border-box;
}
body {
  font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Oxygen, Ubuntu, Cantarell, sans-serif;
  line-height: 1.6;
  color: #333;
  background: #f9f9f9;
}
.header {
  background: #fff;
  border-bottom: 1px solid #e1e4e8;
  padding: 16px 0;
  position: sticky;
  top: 0;
  z-index: 100;
  box-shadow: 0 1px 3px rgba(0,0,0,0.05);
}
.header-content {
  max-width: 1200px;
  margin: 0 auto;
  padding: 0 20px;
  display: flex;
  align-items: center;
  gap: 16px;
}
.home-link {
  color: #0366d6;
  text-decoration: none;
  font-weight: 500;
  display: flex;
  align-items: center;
  gap: 6px;
}
.home-link:hover {
  text-decoration: underline;
}
.container {
  max-width: 900px;
  margin: 40px auto;
  padding: 0 20px;
  background: #fff;
  border-radius: 6px;
  box-shadow: 0 1px 3px rgba(0,0,0,0.1);
}
.content {
  padding: 40px;
}
h1, h2, h3, h4, h5, h6 {
  margin-top: 24px;
  margin-bottom: 16px;
  font-weight: 600;
  line-height: 1.25;
}
h1 { 
  font-size: 2em; 
  border-bottom: 1px solid #eaecef; 
  padding-bottom: 0.3em;
  margin-top: 0;
}
h2 { 
  font-size: 1.5em; 
  border-bottom: 1px solid #eaecef; 
  padding-bottom: 0.3em; 
}
h3 { font-size: 1.25em; }
p {
  margin-bottom: 16px;
}
code {
  background: #f6f8fa;
  padding: 0.2em 0.4em;
  border-radius: 3px;
  font-family: 'Monaco', 'Courier New', monospace;
  font-size: 85%;
}
pre {
  background: #f6f8fa;
  padding: 16px;
  overflow: auto;
  border-radius: 6px;
  line-height: 1.45;
  margin-bottom: 16px;
}
pre code {
  background: transparent;
  padding: 0;
}
blockquote {
  border-left: 4px solid #dfe2e5;
  padding-left: 16px;
  color: #6a737d;
  margin: 16px 0;
}
a {
  color: #0366d6;
  text-decoration: none;
}
a:hover {
  text-decoration: underline;
}
ul, ol {
  padding-left: 2em;
  margin-bottom: 16px;
}
li {
  margin-bottom: 4px;
}
table {
  border-collapse: collapse;
  width: 100%;
  margin: 16px 0;
}
table th, table td {
  border: 1px solid #dfe2e5;
  padding: 6px 13px;
}
table th {
  background: #f6f8fa;
  font-weight: 600;
}
img {
  max-width: 100%;
  height: auto;
}
</style>
</head>
<body>
<div class="header">
  <div class="header-content">
    <a href="${homeLink}" class="home-link">← Trang chủ</a>
    <span style="color: #666;">|</span>
    <span style="color: #666;">${title}</span>
  </div>
</div>
<div class="container">
  <div class="content">
${content}
  </div>
</div>
</body>
</html>`;
}

async function processDocument(relativePath) {
  const sourcePath = path.join(DOCUMENTS_DIR, relativePath);
  const ext = path.extname(relativePath).toLowerCase();
  
  let htmlContent = '';
  let title = path.basename(relativePath, ext);
  
  if (ext === '.pdf') {
    const outputPath = path.join(PUBLIC_DIR, relativePath);
    const outputDir = path.dirname(outputPath);
    if (!fs.existsSync(outputDir)) {
      fs.mkdirSync(outputDir, { recursive: true });
    }
    fs.copyFileSync(sourcePath, outputPath);
    
    return {
      path: relativePath,
      title: title,
      url: '/' + relativePath.replace(/\\/g, '/'),
      isPdf: true
    };
  }
  
  if (ext === '.md') {
    const mdContent = fs.readFileSync(sourcePath, 'utf-8');
    htmlContent = convertMarkdownToHtml(mdContent);
  } else if (ext === '.doc' || ext === '.docx') {
    htmlContent = await convertDocxToHtml(sourcePath);
  }

  const htmlPath = relativePath.replace(/\.(md|docx?)/i, '.html');
  const outputPath = path.join(PUBLIC_DIR, htmlPath);
  
  const outputDir = path.dirname(outputPath);
  if (!fs.existsSync(outputDir)) {
    fs.mkdirSync(outputDir, { recursive: true });
  }

  const fullHtml = createHtmlPage(title, htmlContent, htmlPath);
  fs.writeFileSync(outputPath, fullHtml, 'utf-8');
  
  return {
    path: htmlPath,
    title: title,
    url: '/' + htmlPath.replace(/\\/g, '/'),
    isPdf: false
  };
}

function buildDirectoryTree(files) {
  const tree = {};

  files.forEach(file => {
    const parts = file.path.split(path.sep);
    let current = tree;

    parts.forEach((part, index) => {
      if (index === parts.length - 1) {
        if (!current._files) current._files = [];
        current._files.push(file);
      } else {
        if (!current[part]) {
          current[part] = {};
        }
        current = current[part];
      }
    });
  });

  return tree;
}

function renderTreeHtml(tree, level = 0) {
  let html = '';
  
  const folders = Object.keys(tree).filter(k => k !== '_files');
  const files = tree._files || [];
  
  folders.forEach(folder => {
    html += `
    <div class="folder" style="margin-left: ${level * 20}px;">
      <div class="folder-name">📁 ${folder}</div>
      ${renderTreeHtml(tree[folder], level + 1)}
    </div>`;
  });
  
  files.forEach(file => {
    const icon = file.isPdf ? '📕' : '📄';
    const target = file.isPdf ? ' target="_blank"' : '';
    html += `
    <div class="file" style="margin-left: ${level * 20}px;">
      <a href="${file.url}"${target}>${icon} ${file.title}</a>
    </div>`;
  });
  
  return html;
}

function createIndexPage(files) {
  const tree = buildDirectoryTree(files);
  const treeHtml = renderTreeHtml(tree);
  
  return `<!DOCTYPE html>
<html lang="vi">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1.0">
<title>Tài liệu PSMII</title>
<style>
* {
  margin: 0;
  padding: 0;
  box-sizing: border-box;
}
body {
  font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Oxygen, Ubuntu, Cantarell, sans-serif;
  line-height: 1.6;
  color: #333;
  background: #f9f9f9;
}
.header {
  background: linear-gradient(135deg, #667eea 0%, #764ba2 100%);
  color: white;
  padding: 60px 20px;
  text-align: center;
}
.header h1 {
  font-size: 2.5em;
  margin-bottom: 10px;
}
.header p {
  font-size: 1.1em;
  opacity: 0.9;
}
.container {
  max-width: 900px;
  margin: 40px auto;
  padding: 0 20px;
}
.card {
  background: #fff;
  border-radius: 8px;
  padding: 30px;
  box-shadow: 0 2px 8px rgba(0,0,0,0.1);
  margin-bottom: 30px;
}
.card h2 {
  margin-bottom: 20px;
  color: #333;
  border-bottom: 2px solid #667eea;
  padding-bottom: 10px;
}
.folder {
  margin: 8px 0;
}
.folder-name {
  font-weight: 600;
  color: #555;
  padding: 4px 0;
}
.file {
  padding: 6px 0;
}
.file a {
  color: #0366d6;
  text-decoration: none;
  display: inline-block;
  padding: 4px 8px;
  border-radius: 4px;
  transition: background 0.2s;
}
.file a:hover {
  background: #f0f0f0;
  text-decoration: none;
}
.stats {
  background: #f6f8fa;
  padding: 15px;
  border-radius: 6px;
  margin-top: 20px;
  color: #666;
  font-size: 0.9em;
}
.footer {
  text-align: center;
  padding: 40px 20px;
  color: #666;
  font-size: 0.9em;
}
</style>
</head>
<body>
<div class="header">
  <h1>📚 Tài liệu PSMII</h1>
  <p>Tài liệu học tập và tham khảo</p>
</div>

<div class="container">
  <div class="card">
    <h2>Danh sách tài liệu</h2>
    ${treeHtml}
    <div class="stats">
      📊 Tổng số tài liệu: ${files.length}
    </div>
  </div>
</div>

<div class="footer">
  <p>Tự động tạo bởi build script</p>
</div>
</body>
</html>`;
}

async function build() {
  console.log('🚀 Starting build process...');

  console.log('📂 Scanning documents folder...');
  const documentFiles = await scanDirectory(DOCUMENTS_DIR);
  console.log(`   Found ${documentFiles.length} document(s)`);

  if (documentFiles.length === 0) {
    console.log('⚠️  No documents found. Please add .md or .docx files to the documents folder.');
    return;
  }

  console.log('🔄 Processing documents...');
  const processedFiles = [];
  
  for (const file of documentFiles) {
    console.log(`   Processing: ${file}`);
    const fileInfo = await processDocument(file);
    processedFiles.push(fileInfo);
  }

  console.log('📝 Generating index.html...');
  const indexHtml = createIndexPage(processedFiles);
  const indexPath = path.join(PUBLIC_DIR, 'index.html');
  fs.writeFileSync(indexPath, indexHtml, 'utf-8');

  console.log('✅ Build completed successfully!');
  console.log(`   Generated ${processedFiles.length} HTML file(s)`);
  console.log(`   Output directory: ${PUBLIC_DIR}`);
  console.log('\n📋 Generated files:');
  console.log('   - index.html (main page)');
  processedFiles.forEach(f => {
    console.log(`   - ${f.path}`);
  });
}

build().catch(err => {
  console.error('❌ Build failed:', err);
  process.exit(1);
});
