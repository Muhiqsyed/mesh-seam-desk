const fs=require("node:fs");
const template=fs.readFileSync("app.html","utf8"),core=fs.readFileSync("core.js","utf8");
if(!template.includes("/* CORE */"))throw Error("Core marker missing.");
fs.writeFileSync("index.html",template.replace("/* CORE */",()=>core));
