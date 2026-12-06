# DETERMINATION

Boutique streetwear (français, prix en FCFA) avec un serveur Express. Ne pas ouvrir `index.html` en fichier local : lancer le serveur.

```bash
cd deterimination
npm start
```

Puis ouvrir `http://localhost:PORT` (3000 par défaut).

## Points d'entrée
- `index.html` / `style.css` / `script.js` — boutique
- `server.js` — API, panier par session, commandes, admin
- `login.html` / `admin.html` — gestion du catalogue
- `products.json` — catalogue persisté
- `orders.json` — historique des commandes
- `carts.json` — paniers par cookie de session

## Catalogue
Ajouter / modifier / supprimer via l'admin (`/admin`) ou `products.json`. Chaque produit : `id`, `name`, `price`, `category`, `gender`, `image`, `backImage`, `tag`, `stock`. Les `id` doivent rester uniques. Le panier s'indexe sur `id + taille`.

## Panier et commande
Le panier est lié à un cookie HttpOnly `cart_sid` (un visiteur = un panier). Le stock est contrôlé à l'ajout et décrémenté à la commande. La commande ouvre WhatsApp et enregistre une ligne dans `orders.json`.

## Paiement
WhatsApp / Wave : `WHATSAPP_NUMBER` et `WAVE_NUMBER` (défaut `221774620421`).

## Admin
Identifiants : `ADMIN_USER` et `ADMIN_PASS`. En local, défaut `admin` / `admin123` (avertissement au démarrage). En production (`NODE_ENV=production`), ces variables sont obligatoires. Le jeton expire après 8 h. Les uploads n'acceptent que JPEG, PNG, WebP, GIF (5 Mo max).

## Images
Dossier `images/`. Les balises `img` utilisent `onerror="this.remove()"`.

## Aucun outil
Pas de lint, test, typecheck, formateur ni CI. Vérifier dans le navigateur après `npm start`.
