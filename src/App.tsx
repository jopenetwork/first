import React from 'react';
import { KeyValidator } from './components/KeyValidator';

export default function App() {
  return (
    <div className="container">
      <header className="header">
        <h1>OpenAI API Key 自助校验</h1>
        <p className="subtitle">密钥仅用于本地校验，不会上传到任何服务器</p>
      </header>
      <main>
        <KeyValidator />
      </main>
      <footer className="footer">
        <small>前端静态应用 · Vite + React + TypeScript</small>
      </footer>
    </div>
  );
}
