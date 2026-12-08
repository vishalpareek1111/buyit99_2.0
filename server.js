require('dotenv').config();
const express = require('express');
const path = require('path');
const session = require('express-session');
const helmet = require('helmet');
const rateLimit = require('express-rate-limit');
const bcrypt = require('bcryptjs');
const Database = require('better-sqlite3');

const app = express();
const PORT = process.env.PORT || 3000;
const db = new Database(path.join(__dirname, 'data', 'buyit99.sqlite'));
db.pragma('journal_mode = WAL');
db.exec(`
CREATE TABLE IF NOT EXISTS products (
 id INTEGER PRIMARY KEY AUTOINCREMENT, name TEXT NOT NULL, category TEXT NOT NULL,
 price INTEGER NOT NULL, mrp INTEGER NOT NULL, description TEXT NOT NULL DEFAULT '',
 image TEXT NOT NULL DEFAULT '', stock INTEGER NOT NULL DEFAULT 20, active INTEGER NOT NULL DEFAULT 1,
 created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE TABLE IF NOT EXISTS orders (
 id INTEGER PRIMARY KEY AUTOINCREMENT, order_code TEXT UNIQUE NOT NULL,
 customer_name TEXT NOT NULL, phone TEXT NOT NULL, address TEXT NOT NULL,
 city TEXT NOT NULL, state TEXT NOT NULL, pincode TEXT NOT NULL,
 items_json TEXT NOT NULL, subtotal INTEGER NOT NULL, shipping INTEGER NOT NULL,
 total INTEGER NOT NULL, payment_method TEXT NOT NULL DEFAULT 'COD',
 status TEXT NOT NULL DEFAULT 'Placed', created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE TABLE IF NOT EXISTS admins (id INTEGER PRIMARY KEY AUTOINCREMENT, username TEXT UNIQUE NOT NULL, password_hash TEXT NOT NULL);
`);
const count = db.prepare('SELECT COUNT(*) AS n FROM products').get().n;
if (!count) {
 const seed = [
  ['RGB LED Strip Light (5 Meter)','Electronics',99,299,'Colourful LED strip for your room.','https://images.unsplash.com/photo-1550745165-9bc0b252726f?w=700',45],
  ['Portable Mini Fan','Electronics',199,499,'Rechargeable compact fan for everyday use.','https://images.unsplash.com/photo-1594322436404-5a0526db4d13?w=700',32],
  ['Wireless Earbuds (TWS)','Electronics',299,799,'Compact wireless earbuds with charging case.','https://images.unsplash.com/photo-1606220945770-b5b6c2c55bf1?w=700',28],
  ['Smart Watch','Electronics',299,1199,'Smart everyday watch with fitness features.','https://images.unsplash.com/photo-1523275335684-37898b6baf30?w=700',19],
  ['Handy Vegetable Chopper','Kitchen',99,299,'Quick and easy chopping for your kitchen.','https://images.unsplash.com/photo-1585515320310-259814833e62?w=700',40],
  ['3D Moon Night Lamp','Home Decor',299,699,'Soft ambient light for your bedside.','https://images.unsplash.com/photo-1507473885765-e6ed057f782c?w=700',15],
  ['Ceramic Coffee Mug','Kitchen',199,399,'Minimal ceramic mug for tea and coffee.','https://images.unsplash.com/photo-1514228742587-6b1558f56b4d?w=700',50],
  ['Storage Organizer Box','Home & Living',199,449,'Keep small essentials neatly organised.','https://images.unsplash.com/photo-1600210492486-724fe5c67fb0?w=700',24],
  ['Yoga Resistance Band','Fitness',99,249,'Lightweight resistance band for workouts.','https://images.unsplash.com/photo-1517836357463-d25dfeac3438?w=700',35],
  ['Cute Teddy Bear','Toys & Games',299,599,'A soft cuddly gift for someone special.','https://images.unsplash.com/photo-1559454403-b8fb88521f11?w=700',12],
  ['Classic Casual T-Shirt','Fashion',299,599,'Easy everyday style. Check size before ordering.','https://images.unsplash.com/photo-1521572163474-6864f9cf17ab?w=700',22],
  ['Desk Plant Pot','Home Decor',99,249,'A little green touch for your desk.','https://images.unsplash.com/photo-1485955900006-10f4d324d411?w=700',30]
 ];
 const ins = db.prepare('INSERT INTO products(name,category,price,mrp,description,image,stock) VALUES(?,?,?,?,?,?,?)');
 const tx = db.transaction(rows => rows.forEach(r => ins.run(...r))); tx(seed);
}
const adminUser = process.env.ADMIN_USERNAME || 'admin';
const adminPass = process.env.ADMIN_PASSWORD || 'ChangeThisPassword123!';
if (!db.prepare('SELECT id FROM admins WHERE username=?').get(adminUser)) {
 db.prepare('INSERT INTO admins(username,password_hash) VALUES(?,?)').run(adminUser, bcrypt.hashSync(adminPass, 12));
}
app.use(helmet({ contentSecurityPolicy: false }));
app.use(express.json({ limit: '100kb' }));
app.use(session({ secret: process.env.SESSION_SECRET || 'development-only-change-me', resave: false, saveUninitialized: false, cookie: { httpOnly: true, sameSite: 'lax', secure: process.env.NODE_ENV === 'production', maxAge: 8 * 60 * 60 * 1000 } }));
app.use(express.static(path.join(__dirname, 'public')));
const orderLimiter = rateLimit({ windowMs: 15 * 60 * 1000, limit: 12, standardHeaders: 'draft-7', legacyHeaders: false });
const adminLimiter = rateLimit({ windowMs: 15 * 60 * 1000, limit: 10, standardHeaders: 'draft-7', legacyHeaders: false });
const clean = (v, max=180) => String(v ?? '').trim().slice(0,max);
const isAdmin = (req,res,next) => req.session.admin ? next() : res.status(401).json({error:'Please login as admin.'});

app.get('/api/products', (req,res) => {
 const rows = db.prepare('SELECT id,name,category,price,mrp,description,image,stock FROM products WHERE active=1 ORDER BY id DESC').all();
 res.json(rows);
});
app.get('/api/products/:id', (req,res) => {
 const p = db.prepare('SELECT id,name,category,price,mrp,description,image,stock FROM products WHERE id=? AND active=1').get(Number(req.params.id));
 if (!p) return res.status(404).json({error:'Product not found'}); res.json(p);
});
app.post('/api/orders/track', orderLimiter, (req,res) => {
 const code=clean(req.body?.orderCode,30).toUpperCase(), phone=clean(req.body?.phone,10);
 if(!code || !/^\d{10}$/.test(phone)) return res.status(400).json({error:'Enter your order number and 10-digit mobile number.'});
 const o=db.prepare('SELECT order_code,customer_name,city,state,total,status,created_at FROM orders WHERE order_code=? AND phone=?').get(code,phone);
 if(!o) return res.status(404).json({error:'Order not found. Check the order number and mobile number.'});
 res.json(o);
});
app.post('/api/orders', orderLimiter, (req,res) => {
 const b=req.body||{}; const name=clean(b.name,90), phone=clean(b.phone,10), address=clean(b.address,240), city=clean(b.city,80), state=clean(b.state,80), pincode=clean(b.pincode,6);
 if(name.length<2 || !/^\d{10}$/.test(phone) || address.length<8 || city.length<2 || state.length<2 || !/^\d{6}$/.test(pincode)) return res.status(400).json({error:'Please enter valid delivery details.'});
 if(!Array.isArray(b.items) || !b.items.length || b.items.length>30) return res.status(400).json({error:'Your cart is empty or invalid.'});
 try {
  const items=[]; let subtotal=0;
  for(const raw of b.items){ const id=Number(raw.id), qty=Number(raw.qty); if(!Number.isInteger(qty)||qty<1||qty>10) throw new Error('Invalid quantity.');
   const p=db.prepare('SELECT id,name,price,stock,image FROM products WHERE id=? AND active=1').get(id);
   if(!p || p.stock<qty) throw new Error(`${p?.name || 'A product'} is currently out of stock.`);
   items.push({id:p.id,name:p.name,price:p.price,qty,image:p.image}); subtotal+=p.price*qty;
  }
  const shipping=subtotal>=499?0:40, total=subtotal+shipping;
  const code='B99'+Date.now().toString().slice(-8)+Math.floor(Math.random()*90+10);
  const create=db.transaction(()=>{
   const result=db.prepare(`INSERT INTO orders(order_code,customer_name,phone,address,city,state,pincode,items_json,subtotal,shipping,total) VALUES(?,?,?,?,?,?,?,?,?,?,?)`).run(code,name,phone,address,city,state,pincode,JSON.stringify(items),subtotal,shipping,total);
   const update=db.prepare('UPDATE products SET stock=stock-? WHERE id=?'); items.forEach(i=>update.run(i.qty,i.id)); return result.lastInsertRowid;
  });
  const id=create(); res.status(201).json({success:true,orderCode:code,orderId:id,total,paymentMethod:'Cash on Delivery'});
 }catch(e){res.status(400).json({error:e.message||'Could not place order.'});}
});
app.post('/api/admin/login', adminLimiter, (req,res)=>{
 const username=clean(req.body?.username,80), password=String(req.body?.password||'');
 const user=db.prepare('SELECT * FROM admins WHERE username=?').get(username);
 if(!user || !bcrypt.compareSync(password,user.password_hash)) return res.status(401).json({error:'Incorrect username or password.'});
 req.session.admin={id:user.id,username:user.username}; res.json({success:true,username:user.username});
});
app.post('/api/admin/logout',isAdmin,(req,res)=>req.session.destroy(()=>res.json({success:true})));
app.get('/api/admin/me',(req,res)=>res.json({loggedIn:!!req.session.admin,username:req.session.admin?.username||null}));
app.get('/api/admin/summary',isAdmin,(req,res)=>{
 const total=db.prepare('SELECT COUNT(*) n FROM orders').get().n;
 const revenue=db.prepare("SELECT COALESCE(SUM(total),0) n FROM orders WHERE status!='Cancelled'").get().n;
 const pending=db.prepare("SELECT COUNT(*) n FROM orders WHERE status IN ('Placed','Confirmed')").get().n;
 const products=db.prepare('SELECT COUNT(*) n FROM products WHERE active=1').get().n;
 res.json({total,revenue,pending,products});
});
app.get('/api/admin/orders',isAdmin,(req,res)=>{
 const rows=db.prepare('SELECT * FROM orders ORDER BY id DESC LIMIT 250').all().map(o=>({...o,items:JSON.parse(o.items_json)}));res.json(rows);
});
app.patch('/api/admin/orders/:id',isAdmin,(req,res)=>{
 const allowed=['Placed','Confirmed','Packed','Shipped','Delivered','Cancelled']; const status=clean(req.body?.status,20);
 if(!allowed.includes(status)) return res.status(400).json({error:'Invalid status.'});
 const order=db.prepare('SELECT * FROM orders WHERE id=?').get(Number(req.params.id)); if(!order)return res.status(404).json({error:'Order not found.'});
 if(order.status==='Cancelled' && status!=='Cancelled') return res.status(400).json({error:'Cancelled orders cannot be reopened.'});
 const tx=db.transaction(()=>{db.prepare('UPDATE orders SET status=? WHERE id=?').run(status,order.id); if(status==='Cancelled' && order.status!=='Cancelled'){for(const i of JSON.parse(order.items_json))db.prepare('UPDATE products SET stock=stock+? WHERE id=?').run(i.qty,i.id);}});tx();res.json({success:true});
});
app.get('/api/admin/products',isAdmin,(req,res)=>res.json(db.prepare('SELECT * FROM products ORDER BY id DESC').all()));
app.post('/api/admin/products',isAdmin,(req,res)=>{
 const b=req.body||{}, name=clean(b.name,120), category=clean(b.category,60), description=clean(b.description,500), image=clean(b.image,500), price=Number(b.price), mrp=Number(b.mrp), stock=Number(b.stock);
 if(name.length<2||!category||!Number.isInteger(price)||price<1||price>100000||!Number.isInteger(mrp)||mrp<price||!Number.isInteger(stock)||stock<0||stock>100000) return res.status(400).json({error:'Check product name, category, price, MRP and stock.'});
 const r=db.prepare('INSERT INTO products(name,category,price,mrp,description,image,stock) VALUES(?,?,?,?,?,?,?)').run(name,category,price,mrp,description,image,stock);res.status(201).json({success:true,id:r.lastInsertRowid});
});
app.patch('/api/admin/products/:id',isAdmin,(req,res)=>{
 const b=req.body||{}, active=Number(b.active); if(![0,1].includes(active))return res.status(400).json({error:'Invalid product status.'});
 const r=db.prepare('UPDATE products SET active=? WHERE id=?').run(active,Number(req.params.id));if(!r.changes)return res.status(404).json({error:'Product not found.'});res.json({success:true});
});
app.get('/api/health',(req,res)=>res.json({ok:true,store:'BUYIT99'}));
app.get('/admin',(req,res)=>res.sendFile(path.join(__dirname,'public','admin.html')));
app.get('*',(req,res)=>res.sendFile(path.join(__dirname,'public','index.html')));
app.listen(PORT,()=>console.log(`BUYIT99 running at http://localhost:${PORT}`));
