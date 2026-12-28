// A fresh port for each sample server keeps independent desktop tests isolated.
module.exports = function samplePort() {
  const server = require("node:net").createServer();
  return new Promise((resolve, reject) => {
    server.once("error", reject);
    server.listen(0, "127.0.0.1", () => {
      const port = server.address().port;
      server.close(err => err ? reject(err) : resolve(String(port)));
    });
  });
};
