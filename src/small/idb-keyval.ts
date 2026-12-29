// Names and values in IndexedDB, with the functions of the idb-keyval package.
export type UseStore = <T>(txMode: IDBTransactionMode, callback: (store: IDBObjectStore) => T | PromiseLike<T>) => Promise<T>

export function promisifyRequest<T = undefined>(request: IDBRequest<T> | IDBTransaction): Promise<T> {
  return new Promise((resolve, reject) => {
    const { onsuccess, onerror } = { onsuccess: () => resolve((request as IDBRequest<T>).result), onerror: () => reject(request.error) }
    Object.assign(request, { onsuccess, oncomplete: onsuccess, onerror, onabort: onerror })
  })
}
export function createStore(dbName: string, storeName: string): UseStore {
  let opening: Promise<IDBDatabase> | undefined
  const forget = () => {
    opening = undefined
  }
  return async (mode, callback) => {
    if (!opening) {
      const request = indexedDB.open(dbName)
      request.onupgradeneeded = () => request.result.createObjectStore(storeName)
      opening = promisifyRequest(request)
      // The browser may close it, and then the next call opens it again.
      opening.then((db) => {
        db.onclose = forget
      }, forget)
    }
    return opening.then((db) => callback(db.transaction(storeName, mode).objectStore(storeName)))
  }
}
let own: UseStore | undefined
const standard = (): UseStore => {
  own ??= createStore('keyval-store', 'keyval')
  return own
}
const write = (use: UseStore, change: (store: IDBObjectStore) => void): Promise<void> =>
  use('readwrite', (store) => {
    change(store)
    return promisifyRequest(store.transaction)
  })

// biome-ignore lint/suspicious/noExplicitAny: the caller says what is there.
export function get<T = any>(key: IDBValidKey, customStore: UseStore = standard()): Promise<T | undefined> {
  return customStore('readonly', (store) => promisifyRequest(store.get(key)))
}
// biome-ignore lint/suspicious/noExplicitAny: any value that the browser can copy.
export function set(key: IDBValidKey, value: any, customStore: UseStore = standard()): Promise<void> {
  return write(customStore, (store) => store.put(value, key))
}
/** All or none, and faster than one by one. */
// biome-ignore lint/suspicious/noExplicitAny: any value that the browser can copy.
export function setMany(entries: [IDBValidKey, any][], customStore: UseStore = standard()): Promise<void> {
  return write(customStore, (store) => {
    for (const [key, value] of entries) store.put(value, key)
  })
}
// biome-ignore lint/suspicious/noExplicitAny: the caller says what is there.
export function getMany<T = any>(keys: IDBValidKey[], customStore: UseStore = standard()): Promise<(T | undefined)[]> {
  return customStore('readonly', (store) => Promise.all(keys.map((key) => promisifyRequest<T | undefined>(store.get(key)))))
}
/** Nothing else writes between the reading and the writing. */
// biome-ignore lint/suspicious/noExplicitAny: the caller says what is there.
export function update<T = any>(key: IDBValidKey, updater: (oldValue: T | undefined) => T, customStore: UseStore = standard()): Promise<void> {
  return customStore(
    'readwrite',
    (store) =>
      new Promise<void>((resolve, reject) => {
        const request = store.get(key)
        request.onsuccess = () => {
          try {
            store.put(updater(request.result), key)
            resolve(promisifyRequest(store.transaction))
          } catch (error) {
            reject(error)
          }
        }
        request.onerror = () => reject(request.error)
      }),
  )
}
export function del(key: IDBValidKey, customStore: UseStore = standard()): Promise<void> {
  return write(customStore, (store) => store.delete(key))
}
export function delMany(keys: IDBValidKey[], customStore: UseStore = standard()): Promise<void> {
  return write(customStore, (store) => {
    for (const key of keys) store.delete(key)
  })
}
export function clear(customStore: UseStore = standard()): Promise<void> {
  return write(customStore, (store) => store.clear())
}
export function keys<KeyType extends IDBValidKey>(customStore: UseStore = standard()): Promise<KeyType[]> {
  return customStore('readonly', (store) => promisifyRequest(store.getAllKeys() as unknown as IDBRequest<KeyType[]>))
}
// biome-ignore lint/suspicious/noExplicitAny: the caller says what is there.
export function values<T = any>(customStore: UseStore = standard()): Promise<T[]> {
  return customStore('readonly', (store) => promisifyRequest<T[]>(store.getAll()))
}
// biome-ignore lint/suspicious/noExplicitAny: the caller says what is there.
export function entries<KeyType extends IDBValidKey, ValueType = any>(customStore: UseStore = standard()): Promise<[KeyType, ValueType][]> {
  return customStore('readonly', async (store) => {
    const [names, items] = await Promise.all([promisifyRequest(store.getAllKeys()), promisifyRequest<ValueType[]>(store.getAll())])
    return names.map((name, at) => [name as KeyType, items[at] as ValueType])
  })
}
