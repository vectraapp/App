// Starts Expo with the laptop's current Wi-Fi address, so the phone can reach the backend.
// The address changes when the laptop reconnects to Wi-Fi, so it is read on every start.
const os = require('os');
const { spawn } = require('child_process');

const BACKEND_PORT = 8090;

function lanAddress() {
  for (const list of Object.values(os.networkInterfaces())) {
    for (const net of list || []) {
      if (net.family === 'IPv4' && !net.internal) return net.address;
    }
  }
  return null;
}

const ip = lanAddress();
if (!ip) {
  console.error('No Wi-Fi address found. Connect to Wi-Fi, then run this again.');
  process.exit(1);
}

const apiUrl = `http://${ip}:${BACKEND_PORT}/api/v1`;
console.log(`Phone will reach the backend at ${apiUrl}`);

const child = spawn('npx', ['expo', 'start', '-c', ...process.argv.slice(2)], {
  stdio: 'inherit',
  env: { ...process.env, EXPO_PUBLIC_API_URL: apiUrl },
  shell: true,
});
child.on('exit', (code) => process.exit(code ?? 0));
