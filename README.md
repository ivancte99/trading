# Control de trading

Diario de trading y control de riesgo diario. Es una página web sin servidor: los datos se quedan en tu dispositivo y, si lo activas, en un repositorio privado tuyo.

## Ponerla en internet (una vez, desde el ordenador)

1. Crea una cuenta en github.com si no tienes.
2. En https://github.com/new crea un repositorio llamado `trading`. Déjalo en **Public** y no marques nada más. Aquí solo va el programa, nunca tus operaciones.
3. Pulsa **uploading an existing file** y arrastra **todo lo que hay dentro** de esta carpeta, incluida `.github`. Pulsa **Commit changes**.
4. Ve a **Settings > Pages**. En **Source** elige **Deploy from a branch**, en la rama elige **main** y carpeta **/ (root)**, y pulsa **Save**.
5. En uno o dos minutos estará en `https://TU-USUARIO.github.io/trading/`.

## Ponerla en el móvil

- **iPhone:** ábrela en Safari, pulsa Compartir y **Añadir a pantalla de inicio**.
- **Android:** ábrela en Chrome, menú de los tres puntos y **Añadir a pantalla de inicio**.

Úsala siempre desde ese icono: en iPhone, los datos del icono y los de Safari van por separado.

## Noticias

Se leen solas cada media hora. Para comprobarlo, abre la pestaña **Actions** del repositorio: tiene que salir «Noticias» en verde. Si no aparece:

1. En el repositorio, **Add file > Create new file**.
2. En el nombre escribe `.github/workflows/noticias.yml`.
3. Pega el contenido de ese mismo archivo de esta carpeta y pulsa **Commit changes**.

## Mismos datos en el móvil y el ordenador

En la app, Ajustes > «Mismos datos en el móvil y el ordenador» > «Cómo se hace».

## Actualizarla

Sube los archivos nuevos encima de los antiguos. Tus datos no se tocan.
