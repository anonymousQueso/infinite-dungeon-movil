# Infinite Dungeon · versión móvil 1.0.0

Roguelike de acción en pixel art para Android y iPhone, sin anuncios y con cooperativo de 2 a 4 jugadores.

## Instalarlo en Android

Descarga `compilado/InfiniteDungeon-prueba.apk` en el teléfono, ábrelo y acepta instalar aplicaciones de fuera de la tienda.

## Qué hay en cada carpeta

| Carpeta | Qué es |
|---|---|
| `web/` | El juego. `index.html` es una copia del original más el Alquimista; `movil.js` y `movil.css` son la capa móvil. |
| `android/` | Aplicación nativa de Android (Java). Se abre con Android Studio. |
| `ios/` | Aplicación nativa de iPhone y iPad (Swift). Se abre con Xcode 16 o posterior, en un Mac. |
| `enlace/` | La página que se abre con el enlace de una sala. Hay que subirla a internet. |
| `tienda/` | Iconos, gráfico destacado, capturas, textos y política de privacidad. |
| `herramientas/` | Los scripts de abajo. |
| `compilado/` | El APK de prueba. |

Las reglas, el daño, los enemigos y el guardado son los del juego original: la capa móvil no los modifica.
El Alquimista está desbloqueado desde el principio. Viene de `parapublicar1001` y se añade sólo a esta copia (`herramientas/alquimista.js` y `herramientas/retoques.txt`).

Las salas de esta versión no se mezclan con las de la versión de navegador, que no tiene al Alquimista.

## Cuando cambies el juego

Edita el `index.html` original, que está en la carpeta de encima de esta y no en este repositorio, y ejecuta:

```powershell
powershell -ExecutionPolicy Bypass -File herramientas\actualizar-juego.ps1
```

Para probarlo en un teléfono con depuración USB o en un emulador:

```powershell
powershell -ExecutionPolicy Bypass -File herramientas\compilar-apk-prueba.ps1 -Instalar
```

## Antes de publicar

1. **Identificador**: es `com.infinitedungeon.roguelike`. No se puede cambiar después de la primera subida. Está en `android/app/build.gradle` y en los ajustes del proyecto de Xcode.
2. **Nombre**: comprueba que «Infinite Dungeon» esté libre en ambas tiendas.
3. **Política de privacidad**: rellena los datos entre corchetes de `tienda/politica-de-privacidad.html` y súbela a una dirección pública. Las dos tiendas la piden.
4. **Enlaces de sala**: WhatsApp y similares sólo hacen pulsables los enlaces `https`.
   - Sube la carpeta `enlace` a una dirección pública y pon esa dirección en `ENLACE`, al principio de `web/movil.js`.
   - Cuando el juego esté en App Store, pon su dirección en `APPLE`, dentro de `enlace/index.html`.
   - Mientras `ENLACE` esté vacío se copia `infinitedungeon://sala/CÓDIGO`, que funciona pegándolo en Multijugador.

## Play Store

1. Abre la carpeta `android` en Android Studio y espera a que sincronice.
2. *Build › Generate Signed App Bundle*. Crea tu clave de firma y **guarda una copia fuera de este ordenador**.
3. Sube el `.aab` en Play Console. En cada versión, suma uno a `versionCode`.

## App Store

1. En un Mac, abre `ios/InfiniteDungeon.xcodeproj` (copia la carpeta `parapublicarmobil` entera: `ios` usa `web`).
2. En *Signing & Capabilities* elige tu equipo de Apple Developer.
3. *Product › Archive* y *Distribute App*.
