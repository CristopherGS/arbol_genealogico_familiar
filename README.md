# Árbol Genealógico Familiar

Aplicación web en React y Three.js para visualizar un árbol genealógico familiar en 3D, con fotos, presentación automática y ficha de detalle por persona.

## Uso local

```bash
npm install
npm run dev
```

Abre la URL local que indique Vite, normalmente:

```bash
http://127.0.0.1:5173/
```

## Build

```bash
npm run build
```

## Fotos

Las fotos se guardan en `public/photos`. El formato recomendado es una carpeta por persona, con una o más imágenes:

```text
public/photos/Nombre de la Persona/img.png
public/photos/Nombre de la Persona/img_1.png
public/photos/Nombre de la Persona/img_2.png
```

Las relaciones familiares se configuran en `src/data/familyTree.json`.
