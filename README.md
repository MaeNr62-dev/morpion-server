# 🌐 Morpion Ultimate – Serveur Multijoueur

Serveur Node.js + Socket.io pour le mode multijoueur en ligne.

---

## 📁 Fichiers

```
morpion-server/
├─ server.js        ← Serveur Node.js (à héberger)
├─ online.js        ← Client Socket.io (à copier dans ton projet)
├─ online-ui.js     ← Interface multijoueur (à copier dans ton projet)
├─ online.css       ← Styles (à copier dans ton projet)
├─ package.json
└─ README.md
```

---

## 🚀 Hébergement gratuit sur Railway (recommandé)

### 1. Crée un compte sur Railway
→ https://railway.app (gratuit, pas de carte bancaire)

### 2. Déploie le serveur

**Option A – Via GitHub (le plus simple) :**
1. Push le dossier `morpion-server/` sur un dépôt GitHub
2. Railway → New Project → Deploy from GitHub
3. Sélectionne le dépôt → Railway détecte Node.js automatiquement
4. Le serveur démarre, tu obtiens une URL du type :
   `https://morpion-server-production.up.railway.app`

**Option B – Via Railway CLI :**
```bash
npm install -g @railway/cli
cd morpion-server
railway login
railway init
railway up
```

### 3. Récupère l'URL de ton serveur
Dans Railway → ton projet → Settings → Networking → Public URL

---

## 🔧 Intégration dans Morpion Ultimate

### 1. Copie les fichiers client dans ton projet Morpion Ultimate :
```
online.js     → scripts/online.js
online-ui.js  → scripts/online-ui.js
online.css    → styles/online.css
```

### 2. Ajoute dans `index.html` (dans `<head>`) :
```html
<!-- Socket.io (CDN) -->
<script src="https://cdn.socket.io/4.7.2/socket.io.min.js"></script>

<!-- URL de ton serveur Railway -->
<script>window.MORPION_SERVER_URL = 'https://TON-SERVEUR.railway.app';</script>

<!-- CSS online -->
<link rel="stylesheet" href="styles/online.css" />
```

### 3. Ajoute les scripts dans `index.html` (avant `</body>`) :
```html
<!-- Après les autres scripts -->
<script src="scripts/online.js"></script>
<script src="scripts/online-ui.js"></script>
```

### 4. Remplace `TON-SERVEUR` par ton URL Railway dans le `<script>` ci-dessus.

---

## 🎮 Fonctionnalités

| Feature | Détail |
|---------|--------|
| Salon privé | Code 6 chiffres à partager |
| Matchmaking | File d'attente par mode |
| Modes | 1v1, 2v2, 3v3, 4v4 |
| Chat | Messages en temps réel |
| Reconnexion | Reprise automatique si coupure |
| Revanche | Vote pour rejouer |

---

## 🧪 Test en local

```bash
cd morpion-server
npm install
npm start
# Serveur sur http://localhost:3001
```

Puis dans `index.html` change l'URL :
```html
<script>window.MORPION_SERVER_URL = 'http://localhost:3001';</script>
```

---

## 🔁 Alternative : Render.com

1. https://render.com → New Web Service
2. Connecte ton GitHub
3. Root Directory : `morpion-server`
4. Build Command : `npm install`
5. Start Command : `node server.js`
6. Instance type : **Free**
7. → Create Web Service

> ⚠️ Sur Render gratuit, le serveur "dort" après 15 min d'inactivité.
> Railway est recommandé pour éviter ce comportement.
