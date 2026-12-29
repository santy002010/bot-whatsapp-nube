const { GoogleGenerativeAI } = require('@google/generative-ai');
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
    'Mantené un tono amable. Nada de insultos ni contenido para adultos.'
].join(' ');

function wait(ms) {
    return new Promise((resolve) => setTimeout(resolve, ms));
}

async function askGemini(config, prompt, usePro = false) {
    if (!config.geminiKey || config.geminiKey === 'TU_API_KEY_AQUI') {
        throw new Error('Falta GEMINI_KEY');
    }
    const genAI = new GoogleGenerativeAI(config.geminiKey);
    const models = (usePro
        ? [config.geminiModelPro, 'gemini-3.1-pro-preview', 'gemini-3.6-flash']
        : [config.geminiModel, 'gemini-3.6-flash', 'gemini-3.7-flash']
    ).filter(Boolean);

    let lastError;
    for (const modelName of models) {
        for (let attempt = 0; attempt < 3; attempt += 1) {
            try {
                const model = genAI.getGenerativeModel({
                    model: modelName,
                    systemInstruction: STYLE
                });
                const result = await model.generateContent(prompt);
                const text = cleanForWhatsApp(result.response.text());
                if (text) return text;
            } catch (err) {
                lastError = err;
                await wait(700 * (attempt + 1));
            }
        }
    }
    throw lastError || new Error('Gemini no respondio');
}

module.exports = { askGemini };
