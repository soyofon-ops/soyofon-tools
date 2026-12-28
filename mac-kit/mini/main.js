// 只看繪圖加速有沒有起來
const { app, BrowserWindow } = require('electron');
if (process.env.DATA) app.setPath('userData', process.env.DATA);
app.whenReady().then(async () => {
  const w = new BrowserWindow({ width: 300, height: 200, show: false });
  await w.loadURL('about:blank');
  const r = await w.webContents.executeJavaScript("(()=>{const g=document.createElement('canvas').getContext('webgl2');const e=g&&g.getExtension('WEBGL_debug_renderer_info');return g?String(g.getParameter(e?e.UNMASKED_RENDERER_WEBGL:g.RENDERER)).slice(0,70):'none'})()");
  console.log('STATUS ' + r);
});
