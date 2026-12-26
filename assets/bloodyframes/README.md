# Bloodyframes Promo Scene

This folder contains `scene.blood.example`, a ready-to-render [bloodyframes](https://github.com/tuancookiez-hub/bloodyframes) scene for the **Bloodline** animated banner.

## Render with `bf`

Keep rendered scenes outside the `bloodyframes` checkout:

```sh
mkdir -p /tmp/bloodline-banner
cp assets/bloodyframes/scene.blood.example /tmp/bloodline-banner/scene.blood
bf preview /tmp/bloodline-banner --web
bf inspect /tmp/bloodline-banner
bf render /tmp/bloodline-banner assets/banner.webp
```
