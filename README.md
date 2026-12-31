# Bot de WhatsApp

Bot de WhatsApp (Baileys). La sesion queda en MongoDB.

## Comandos

Publicos: `/ayuda`, `/gemini`, `/geminiP`, `/letras`, `/reddit`, `/pin`, `/ruleta`, `/test`.

Admins: `/status`, `/on`, `/off`, `/admins`, `/admin`, `/adminslist`, `/ban`, `/unban`, `/baneados`.

`/reddit` descarta publicaciones marcadas para adultos. `/pin` usa busqueda segura.

## Variables

Obligatorias:

- `MONGO_URI`
- `HOST_NUMBER` o `NUMERO_DE_HOST` (el secreto de Fly puede llamarse `NÚMERO_DE_HOST`)

Opcionales:

- `GEMINI_KEY`, `GEMINI_MODEL`, `GEMINI_MODEL_PRO`
- `GOOGLE_SEARCH_KEY`, `GOOGLE_CX` (o `PINTEREST_CX`)
- `PUBLIC_URL` para el ping que mantiene el proceso despierto
- `PORT` (por defecto 10000)

## Render

El plan Free no pide tarjeta. No agregues una: si te pasás de datos, el servicio se pausa en vez de cobrarte.

Un solo servicio, tipo Web, entorno Node, plan Free. Render pone `RENDER_EXTERNAL_URL` solo, y con eso el bot se despierta solo. No crees un segundo servicio: hay 750 horas gratis y un mes tiene 744.

En el celular o en una computadora:

```bash
npm install
npm start
```

El codigo de vinculacion se imprime en los logs la primera vez.
