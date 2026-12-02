# DETERMINATION

Boutique streetwear statique (français, prix en FCFA). Ouvrez `index.html` directement — pas de build, pas de serveur de développement, pas de gestionnaire de paquets.

## Points d'entrée
- `index.html` — la seule page
- `style.css` — tous les styles
- `script.js` — toute la logique, y compris le catalogue produits

## Catalogue produits
Les produits sont codés en dur dans `script.js` sous forme d'un tableau `products` (`script.js:9`). Pour ajouter/modifier/supprimer un article, éditez ce tableau — chaque entrée doit contenir `id`, `name`, `price`, `category`, `image`, `backImage`, `tag`.

**Veillez à ce que les `id` restent uniques.** Le panier s'indexe sur `id + taille`, donc des ids en double peuvent fusionner des articles différents.

## Paiement
Le paiement ouvre un lien WhatsApp (`wa.me/...`). Le numéro est codé en dur à `script.js:6` (`WHATSAPP_NUMBER`). S'il est invalide, le paiement affiche une alerte et s'interrompt.

## Panier
Le panier est en mémoire uniquement (`let cart = []` à `script.js:115`) — il est réinitialisé au rechargement. Il n'y a pas de persistance ni de backend.

## Images
Les images produits se trouvent dans `images/`. Les balises `img` utilisent `onerror="this.remove()"` : les images manquantes disparaissent silencieusement au lieu d'afficher une icône cassée.

## Aucun outil
Il n'y a pas de lint, de test, de typecheck, de formateur ni de CI. Vérifiez les changements en ouvrant `index.html` dans un navigateur.
