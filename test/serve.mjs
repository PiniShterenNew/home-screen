import http from "node:http"; import fs from "node:fs"; import path from "node:path"; import feeds from "../api/feeds.js";
const T={".html":"text/html",".js":"text/javascript",".css":"text/css",".json":"application/json",".webmanifest":"application/json",".png":"image/png",".woff2":"font/woff2"};
http.createServer(async (q,s)=>{const u=new URL(q.url,"http://x");
 if(u.pathname.startsWith("/box/")){const c=[];for await(const x of q)c.push(x);const r=await fetch("http://127.0.0.1:5721/"+u.pathname.slice(5),{method:q.method,body:c.length?Buffer.concat(c):undefined});s.end(Buffer.from(await r.arrayBuffer()));return}
 if(u.pathname==="/api/feeds"){const c=[];for await(const x of q)c.push(x);q.body=JSON.parse(Buffer.concat(c)||"{}");s.status=(n)=>{s.statusCode=n;return s};s.json=(o)=>{s.setHeader("content-type","application/json");s.end(JSON.stringify(o))};return feeds(q,s)}
 let f=path.join("../dist",u.pathname);if(f.endsWith("/"))f+="index.html";if(!fs.existsSync(f)){s.statusCode=404;return s.end()}s.setHeader("content-type",(T[path.extname(f)]||"text/plain")+";charset=utf-8");fs.createReadStream(f).pipe(s)}).listen(5720);
