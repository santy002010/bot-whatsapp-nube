const { MongoClient } = require('mongodb');

let client = null;

async function connectMongo(uri) {
    if (client) return client;
    client = new MongoClient(uri);
    await client.connect();
    return client;
}

async function loadNumbers(collection) {
    const docs = await collection.find({}).toArray();
    return docs.map((doc) => doc.numero).filter(Boolean);
}

async function saveNumbers(collection, numbers) {
    if (!collection) return;
    await collection.deleteMany({});
    if (numbers.length) {
        await collection.insertMany(numbers.map((numero) => ({ numero })));
    }
}

module.exports = { connectMongo, loadNumbers, saveNumbers };
