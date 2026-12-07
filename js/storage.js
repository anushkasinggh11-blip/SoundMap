let connection;
function openSessions() {
  if (!connection) {
    connection = new Promise((resolve, reject) => {
      const request = indexedDB.open("soundmap", 1);
      request.onupgradeneeded = () => request.result.createObjectStore("sessions", { keyPath: "id" });
      request.onblocked = () => reject(new Error("Another tab is blocking session storage."));
      request.onerror = () => reject(request.error);
      request.onsuccess = () => {
        const db = request.result;
        db.onversionchange = () => { db.close(); connection = null; };
        resolve(db);
      };
    }).catch(error => { connection = null; throw error; });
  }
  return connection;
}

async function operation(mode, change) {
  const db = await openSessions();
  return new Promise((resolve, reject) => {
    const tx = db.transaction("sessions", mode);
    const store = tx.objectStore("sessions");
    let result;
    change(store, value => { result = value; });
    tx.oncomplete = () => resolve(result);
    tx.onabort = () => reject(tx.error ?? new Error("Session storage was interrupted."));
  });
}

export const listSessions = () => operation("readonly", (store, done) => {
  const request = store.getAll();
  request.onsuccess = () => done(request.result);
});
export const getSession = id => operation("readonly", (store, done) => {
  const request = store.get(id);
  request.onsuccess = () => done(request.result);
});
export const saveSession = record => operation("readwrite", store => store.put(record));
export const deleteSession = id => operation("readwrite", store => store.delete(id));

export const renameSession = (id, name) => operation("readwrite", (store, done) => {
  const request = store.get(id);
  request.onsuccess = () => {
    if (!request.result) return done(false);
    store.put({ ...request.result, name, updatedAt: Date.now() });
    done(true);
  };
});
