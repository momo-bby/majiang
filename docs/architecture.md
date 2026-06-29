# 系统架构

```mermaid
flowchart LR
    User[用户] --> Frontend[原生 HTML/CSS/JavaScript 前端]
    Frontend --> Backend[Java 17 + Spring Boot 后端]
    Backend --> Data[数据与游戏状态]
```

后续系统将以前端页面调用后端接口的方式逐步扩展。
