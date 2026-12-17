const express = require('express');
const multer = require('multer');
const { Storage } = require('@google-cloud/storage');
const path = require('path');
const crypto = require('crypto');
require('dotenv').config();

const app = express();
const PORT = process.env.PORT || 3000;
const BUCKET_NAME = process.env.GCS_BUCKET_NAME;

// Inicializa Cloud Storage (en la VM usa la Service Account automáticamente)
const storage = new Storage();
const bucket = storage.bucket(BUCKET_NAME);

// Multer en memoria para no llenar el disco de la VM
const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 25 * 1024 * 1024 }, // Límite de 25 MB
});

// Servir el frontend estático desde /public
app.use(express.static(path.join(__dirname, 'public')));

// Ruta para subir archivos
app.post('/upload', upload.single('file'), async (req, res) => {
  try {
    if (!req.file) {
      return res.status(400).json({ error: 'No se envió ningún archivo.' });
    }

    // Nombre único para evitar sobrescribir archivos
    const uniquePrefix = crypto.randomBytes(6).toString('hex');
    const safeName = req.file.originalname.replace(/[^a-zA-Z0-9._-]/g, '_');
    const blobName = `${uniquePrefix}-${safeName}`;
    const blob = bucket.file(blobName);

    const blobStream = blob.createWriteStream({
      resumable: false,
      contentType: req.file.mimetype,
    });

    blobStream.on('error', (err) => {
      console.error('Error subiendo a GCS:', err);
      res.status(500).json({ error: 'Error al subir el archivo a la nube.' });
    });

    blobStream.on('finish', () => {
      // URL pública directa del objeto en Cloud Storage
      const publicUrl = `https://storage.googleapis.com/${bucket.name}/${blob.name}`;
      res.status(200).json({
        message: 'Archivo subido correctamente',
        fileName: req.file.originalname,
        size: req.file.size,
        url: publicUrl,
      });
    });

    blobStream.end(req.file.buffer);
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: 'Error interno del servidor.' });
  }
});

app.listen(PORT, () => {
  console.log(`QuickShare Cloud corriendo en http://localhost:${PORT}`);
});