// Local API server (the same Express app that Vercel runs as a serverless function)
const app = require('./app');
const PORT = process.env.PORT || 3001;
app.listen(PORT, () => console.log(`API running on http://localhost:${PORT}`));
