// Windows dışında arayüzü denemek için örnek ölçüm üretir. Windows'ta hiç yüklenmez.
const APPS = ['Google Chrome', 'Visual Studio Code', 'Discord'];
module.exports = function start(onSample) {
  let i = 0;
  const timer = setInterval(() => {
    i++;
    onSample({
      fg: { exe: 'x', name: APPS[i % 3] },
      top: [
        { name: 'Google Chrome', cpu: 18.4, mem: 2.1e9 },
        { name: 'Visual Studio Code', cpu: 7.2, mem: 9e8 },
        { name: 'Discord', cpu: 2.1, mem: 4e8 },
      ],
      cpuTotal: 31,
      temp: { value: 62 + (i % 5), source: 'zone' },
    });
  }, 1000);
  return { kill: () => clearInterval(timer) };
};
