import 'dotenv/config';

import { createApp } from './app';

const port = Number(process.env.PORT ?? '4000');
const app = createApp();

app.listen(port, () => {
  process.stdout.write(`LogLens backend listening on port ${port}\n`);
});
