const { cleanForWhatsApp } = require('./text');

const STYLE = [
    'Respondés dentro de un chat de WhatsApp.',
    'Escribí en español rioplatense, salvo que la persona escriba en otro idioma: en ese caso respondé en ese idioma.',
    'Sé claro, corto y fácil de leer en el celular.',
    'No uses títulos con #, tablas ni bloques de código.',
    'No uses doble asterisco. Si necesitás resaltar, usá un solo asterisco: *así*.',
    'No te presentes ni pongas prefijos como Gemini, Respuesta o Asistente.',
    'No empieces con un saludo si no te saludaron.',
    'Separá ideas con un renglón vacío.',
    'Si enumerás, usá 1. 2. 3. o un punto medio.',
    'Mantené un tono amable. Nada de insultos ni contenido para adultos.',
    'Si el mensaje dice quién escribe o quién es el dueño del bot, usá ese dato solo cuando te lo pregunten. No lo repitas en cada respuesta.',
    'Respondé solo a la pregunta actual. Lo anterior es contexto y no lo vuelvas a contestar.'
].join(' ');

const FLASH_MODELS = ['gemini-flash-latest', 'gemini-3.5-flash-lite', 'gemini-2.5-flash'];
const PRO_MODELS = ['gemini-3.1-pro-preview', 'gemini-flash-latest'];

function wait(ms) {
    return new Promise((resolve) => setTimeout(resolve, ms));
}

function failureKind(err) {
    const message = String(err?.message || '').toLowerCase();
    if (err?.status === 401 || err?.status === 403 || message.includes('api key')) return 'stop';
    if (err?.status === 429 || err?.status === 503 || message.includes('unavailable') || message.includes('overloaded')) {
        return 'retry';
    }
    return 'skip';
}

async function callModel(key, model, prompt, images) {
    const parts = [{ text: prompt }];
    for (const image of images || []) {
        if (!image?.data) continue;
        parts.push({
            inlineData: {
                mimeType: image.mimeType || 'image/jpeg',
                data: Buffer.from(image.data).toString('base64')
            }
        });
    }
    const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(key)}`;
    const res = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
            systemInstruction: { parts: [{ text: STYLE }] },
            contents: [{ role: 'user', parts }],
            generationConfig: { maxOutputTokens: 700, temperature: 0.6 }
        }),
        signal: AbortSignal.timeout(images?.length ? 28000 : 18000)
    });
    const json = await res.json().catch(() => ({}));
    if (!res.ok) {
        const error = new Error(json?.error?.message || `Gemini respondio ${res.status}`);
        error.status = res.status;
        throw error;
    }
    const replyParts = json?.candidates?.[0]?.content?.parts || [];
    return cleanForWhatsApp(replyParts.map((part) => part.text || '').join(''));
}

async function askGemini(config, prompt, usePro = false, images) {
    if (!config.geminiKey || config.geminiKey === 'TU_API_KEY_AQUI') {
        throw new Error('Falta GEMINI_KEY');
    }
    const preferred = usePro ? config.geminiModelPro : config.geminiModel;
    const models = [...new Set([preferred, ...(usePro ? PRO_MODELS : FLASH_MODELS)].filter(Boolean))];
    let lastError;

    for (const model of models) {
        try {
            const text = await callModel(config.geminiKey, model, prompt, images);
            if (text) return text;
        } catch (err) {
            lastError = err;
            const kind = failureKind(err);
            if (kind === 'stop') throw err;
            if (kind === 'retry') {
                await wait(600);
                try {
                    const text = await callModel(config.geminiKey, model, prompt, images);
                    if (text) return text;
                } catch (retryErr) {
                    lastError = retryErr;
                    if (failureKind(retryErr) === 'stop') throw retryErr;
                }
            }
        }
    }
    throw lastError || new Error('Gemini no respondio');
}

module.exports = { askGemini, failureKind };
