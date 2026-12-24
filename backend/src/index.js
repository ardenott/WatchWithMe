import { httpServer, IS_DEV } from './app.js';
import { startSessionCleanup } from './services/sessionCleanup.js';

const PORT = parseInt(process.env.PORT || '3000');

startSessionCleanup();
httpServer.listen(PORT, '0.0.0.0', () => {
  console.log(`WatchWithMe running on http://0.0.0.0:${PORT} [${IS_DEV ? 'development' : 'production'}]`);
});
