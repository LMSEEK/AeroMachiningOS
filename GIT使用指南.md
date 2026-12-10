# AeroMachiningOS Git 使用指南

## 📁 仓库结构

```
AeroMachiningOS/
├── backend/          # NestJS 后端
├── frontend/         # Vue3 前端
├── docker-compose.yml
├── .gitignore
├── 开发日志_20260524.md
└── 开发规划.md
```

---

## 🚀 基础命令

### 克隆仓库
```bash
git clone <仓库地址>
cd AeroMachiningOS
```

### 查看状态
```bash
git status
```

### 添加文件
```bash
git add .                    # 添加所有文件
git add backend/src/file.ts  # 添加单个文件
```

### 提交代码
```bash
git commit -m "描述信息"
```

### 推送到远程
```bash
git push origin master
```

---

## 🏷️ 版本管理

### 当前版本
```bash
当前版本: v1.0.0
提交哈希: e7ba9b9
```

### 查看版本标签
```bash
git tag -l
```

### 创建新版本标签
```bash
git tag -a v1.1.0 -m "版本描述"
git push origin v1.1.0
```

### 回溯到指定版本
```bash
# 方式一：只读查看
git checkout v1.0.0

# 方式二：创建新分支继续开发
git checkout -b feature/new-feature v1.0.0
```

---

## 🌿 分支管理

### 创建功能分支
```bash
git checkout -b feature/功能名称
```

### 切换分支
```bash
git checkout master
git checkout feature/功能名称
```

### 合并分支
```bash
git checkout master
git merge feature/功能名称
```

### 删除分支
```bash
git branch -d feature/功能名称
```

---

## 📊 日志查看

### 查看提交历史
```bash
git log --oneline          # 简洁格式
git log --oneline -10      # 最近10条
git log --graph            # 图形化展示
```

### 查看版本差异
```bash
git diff v1.0.0..v1.1.0    # 比较两个版本
git diff HEAD~1..HEAD      # 比较最近两次提交
```

---

## 🔄 撤销操作

### 撤销未提交的修改
```bash
git checkout -- filename   # 撤销单个文件
git reset --hard HEAD      # 撤销所有修改
```

### 撤销已提交的修改
```bash
git revert HEAD            # 创建撤销提交
git reset --hard <commit>  # 强制回滚（谨慎使用）
```

---

## 📝 提交规范

```
类型: 描述

示例:
- feat: 新增用户管理功能
- fix: 修复登录页面bug
- docs: 更新API文档
- style: 代码格式化
- refactor: 重构代码
- test: 添加测试用例
```

---

## 📌 工作流程建议

```
1. git pull origin master    # 拉取最新代码
2. git checkout -b feature/xxx  # 创建功能分支
3. 开发代码...
4. git add .                # 添加修改
5. git commit -m "feat: xxx" # 提交
6. git push origin feature/xxx # 推送
7. 创建 Pull Request
8. 代码审查
9. 合并到 master
10. git tag -a vx.x.x       # 创建版本标签
```

---

## 📞 常见问题

### Q: 忘记提交密码怎么办？
A: 使用管理员账号登录后修改密码

### Q: 版本冲突怎么办？
```bash
git stash                  # 暂存当前修改
git pull origin master     # 拉取最新代码
git stash pop              # 恢复修改并手动解决冲突
```

### Q: 如何查看某个文件的历史修改？
```bash
git log --oneline -- filename
git show <commit>:filename  # 查看指定版本的文件内容
```
