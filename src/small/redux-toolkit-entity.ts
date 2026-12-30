/** Redux Toolkit: lists of things with an id, kept as { ids, entities }. createEntityAdapter and createDraftSafeSelector. */
import { current, type Draft, isDraft, produce } from './immer.js'
import { type Id as Clean, isFluxStandardAction, type PayloadAction, type WithRequiredProp } from './redux-toolkit-action.js'
import { type CreateSelectorFunction, createSelectorCreator, weakMapMemoize } from './reselect.js'

// biome-ignore lint/suspicious/noExplicitAny: the things are of any type
type Any = any
declare const process: { env: { NODE_ENV?: string } }

// Types

// The type of what an index gives says if the project uses noUncheckedIndexedAccess: it is only read by the types.
const anItem = /* @__PURE__ */ (() => (({}) as Record<string, 0>).a)()
export type UncheckedIndexedAccess<T> = [undefined] extends [typeof anItem] ? T | undefined : T
export type EntityId = number | string
export type Comparer<T> = (a: T, b: T) => number
export type IdSelector<T, Id extends EntityId> = (model: T) => Id
export type Update<T, Id extends EntityId> = {
  id: Id
  changes: Partial<T>
}
export type RemoveManyFilter<T> = {
  where: Partial<T>
}
export interface EntityState<T, Id extends EntityId> {
  ids: Id[]
  entities: Record<Id, T>
}
export interface EntityAdapterOptions<T, Id extends EntityId> {
  selectId?: IdSelector<T, Id>
  sortComparer?: false | Comparer<T>
}
export type PreventAny<S, T, Id extends EntityId> = true | false extends (S extends never ? true : false) ? EntityState<T, Id> : S
export type DraftableEntityState<T, Id extends EntityId> = EntityState<T, Id> | Draft<EntityState<T, Id>>
export interface EntityStateAdapter<T, Id extends EntityId> {
  addOne<S extends DraftableEntityState<T, Id>>(state: PreventAny<S, T, Id>, entity: T): S
  addOne<S extends DraftableEntityState<T, Id>>(state: PreventAny<S, T, Id>, action: PayloadAction<T>): S
  addMany<S extends DraftableEntityState<T, Id>>(state: PreventAny<S, T, Id>, entities: readonly T[] | Record<Id, T>): S
  addMany<S extends DraftableEntityState<T, Id>>(
    state: PreventAny<S, T, Id>,
    entities: PayloadAction<readonly T[] | Record<Id, T>>
  ): S
  setOne<S extends DraftableEntityState<T, Id>>(state: PreventAny<S, T, Id>, entity: T): S
  setOne<S extends DraftableEntityState<T, Id>>(state: PreventAny<S, T, Id>, action: PayloadAction<T>): S
  setMany<S extends DraftableEntityState<T, Id>>(state: PreventAny<S, T, Id>, entities: readonly T[] | Record<Id, T>): S
  setMany<S extends DraftableEntityState<T, Id>>(
    state: PreventAny<S, T, Id>,
    entities: PayloadAction<readonly T[] | Record<Id, T>>
  ): S
  setAll<S extends DraftableEntityState<T, Id>>(state: PreventAny<S, T, Id>, entities: readonly T[] | Record<Id, T>): S
  setAll<S extends DraftableEntityState<T, Id>>(
    state: PreventAny<S, T, Id>,
    entities: PayloadAction<readonly T[] | Record<Id, T>>
  ): S
  removeOne<S extends DraftableEntityState<T, Id>>(state: PreventAny<S, T, Id>, key: Id): S
  removeOne<S extends DraftableEntityState<T, Id>>(state: PreventAny<S, T, Id>, key: PayloadAction<Id>): S
  removeMany<S extends DraftableEntityState<T, Id>>(state: PreventAny<S, T, Id>, filter: RemoveManyFilter<T>): S
  removeMany<S extends DraftableEntityState<T, Id>>(state: PreventAny<S, T, Id>, filter: PayloadAction<RemoveManyFilter<T>>): S
  removeMany<S extends DraftableEntityState<T, Id>>(state: PreventAny<S, T, Id>, keys: readonly Id[]): S
  removeMany<S extends DraftableEntityState<T, Id>>(state: PreventAny<S, T, Id>, keys: PayloadAction<readonly Id[]>): S
  removeAll<S extends DraftableEntityState<T, Id>>(state: PreventAny<S, T, Id>): S
  updateOne<S extends DraftableEntityState<T, Id>>(state: PreventAny<S, T, Id>, update: Update<T, Id>): S
  updateOne<S extends DraftableEntityState<T, Id>>(state: PreventAny<S, T, Id>, update: PayloadAction<Update<T, Id>>): S
  updateMany<S extends DraftableEntityState<T, Id>>(state: PreventAny<S, T, Id>, updates: ReadonlyArray<Update<T, Id>>): S
  updateMany<S extends DraftableEntityState<T, Id>>(
    state: PreventAny<S, T, Id>,
    updates: PayloadAction<ReadonlyArray<Update<T, Id>>>
  ): S
  upsertOne<S extends DraftableEntityState<T, Id>>(state: PreventAny<S, T, Id>, entity: T): S
  upsertOne<S extends DraftableEntityState<T, Id>>(state: PreventAny<S, T, Id>, entity: PayloadAction<T>): S
  upsertMany<S extends DraftableEntityState<T, Id>>(state: PreventAny<S, T, Id>, entities: readonly T[] | Record<Id, T>): S
  upsertMany<S extends DraftableEntityState<T, Id>>(
    state: PreventAny<S, T, Id>,
    entities: PayloadAction<readonly T[] | Record<Id, T>>
  ): S
}
export interface EntitySelectors<T, V, IdType extends EntityId> {
  selectIds: (state: V) => IdType[]
  selectEntities: (state: V) => Record<IdType, T>
  selectAll: (state: V) => T[]
  selectTotal: (state: V) => number
  selectById: (state: V, id: IdType) => Clean<UncheckedIndexedAccess<T>>
  selectByIds: (state: V, ids: readonly IdType[]) => T[]
}
export interface EntityStateFactory<T, Id extends EntityId> {
  getInitialState(state?: undefined, entities?: Record<Id, T> | readonly T[]): EntityState<T, Id>
  getInitialState<S extends object>(state: S, entities?: Record<Id, T> | readonly T[]): EntityState<T, Id> & S
}
export interface EntityAdapter<T, Id extends EntityId>
  extends EntityStateAdapter<T, Id>,
    EntityStateFactory<T, Id>,
    Required<EntityAdapterOptions<T, Id>> {
  getSelectors(selectState?: undefined, options?: GetSelectorsOptions): EntitySelectors<T, EntityState<T, Id>, Id>
  getSelectors<V>(selectState: (state: V) => EntityState<T, Id>, options?: GetSelectorsOptions): EntitySelectors<T, V, Id>
}
type AnyCreateSelectorFunction = CreateSelectorFunction<Any, Any, Any>
export type GetSelectorsOptions = {
  createSelector?: AnyCreateSelectorFunction
}

// createDraftSafeSelector

const plain = (value: Any): Any => (isDraft(value) ? current(value) : value)
/** A createSelectorCreator whose selectors can read the draft of a reducer. */
export const createDraftSafeSelectorCreator: typeof createSelectorCreator = (...options: Any[]): Any => {
  const createSelector = (createSelectorCreator as Any)(...options)
  const create = (...args: Any[]): Any => {
    const selector = createSelector(...args)
    return Object.assign((value: Any, ...rest: Any[]) => selector(plain(value), ...rest), selector)
  }
  return Object.assign(create, { withTypes: () => create })
}
export const createDraftSafeSelector: CreateSelectorFunction = /* @__PURE__ */ createDraftSafeSelectorCreator(weakMapMemoize)

// createEntityAdapter

/** What an operation did, for the order of the ids. */
interface Changes {
  added: Any[]
  updated: Any[]
  removed: Any[]
  renamed: Any
}
const noChanges = (): Changes => ({ added: [], updated: [], removed: [], renamed: {} })
const listOf = (things: Any): Any[] => (Array.isArray(things) ? things : Object.values(things))

function idOf(entity: Any, selectId: Any): Any {
  const id = selectId(entity)
  if (process.env.NODE_ENV !== 'production' && id === undefined) {
    console.warn('The entity passed to the `selectId` implementation returned undefined.', 'You should probably provide your own `selectId` implementation.', 'The entity that was passed:', entity, 'The `selectId` implementation:', selectId.toString())
  }
  return id
}

function operationsOf(selectId: Any): Record<string, (value: Any, state: Any) => Changes> {
  /** The id as it is in the list: a key of an object is always a text, and the id can be a number. */
  const storedId = (id: Any, entities: Any): Any => {
    const entity = entities[id]
    const stored = entity ? selectId(entity) : id
    return String(stored) === String(id) ? stored : id
  }
  const addMany = (things: Any, state: Any, changes = noChanges()): Changes => {
    const { entities } = state
    for (const entity of listOf(things)) {
      const id = idOf(entity, selectId)
      if (id in entities) continue
      entities[id] = entity
      changes.added.push(id)
    }
    return changes
  }
  const setMany = (things: Any, state: Any): Changes => {
    const changes = noChanges()
    const { entities } = state
    const list = listOf(things)
    let added = new Set<Any>()
    const updated = new Set<Any>()
    let has: ((id: Any) => boolean) | undefined
    for (const entity of list) {
      const id = idOf(entity, selectId)
      if (id in entities) {
        if (!has) {
          const ids = plain(state.ids)
          const all = list.length === 1 ? undefined : new Set(ids)
          has = (each) => (all ? all.has(each) : ids.includes(each))
        }
        const stored = has(id) && !(id in changes.renamed) ? id : storedId(id, entities)
        const isNew = added.has(stored)
        if (stored !== id) {
          if (isNew) added = new Set([...added].map((each) => (each === stored ? id : each)))
          else {
            changes.renamed[stored] = id
            updated.delete(stored)
          }
        }
        if (!isNew) updated.add(id)
      } else added.add(id)
      entities[id] = entity
    }
    changes.added = [...added]
    changes.updated = [...updated]
    return changes
  }
  const removeMany = (keysOrFilter: Any, state: Any): Changes => {
    const changes = noChanges()
    let keys = keysOrFilter
    if (!Array.isArray(keysOrFilter)) {
      const { where } = keysOrFilter
      const names = Object.keys(where)
      const entities = plain(state.entities)
      keys = names.length ? plain(state.ids).filter((id: Any) => names.every((name) => entities[id][name] === where[name])) : []
    }
    for (const id of keys) {
      if (!(id in state.entities)) continue
      delete state.entities[id]
      changes.removed.push(id)
    }
    return changes
  }
  const updateMany = (updates: Any, state: Any, changes = noChanges()): Changes => {
    const { entities } = state
    const byId: Record<string, { id: Any; changes: Any }> = {}
    for (const { id, changes } of updates) if (id in entities) byId[id] = { id, changes: { ...byId[id]?.changes, ...changes } }
    const added = new Set(changes.added)
    const updated = new Set(changes.updated)
    const ready: [Any, Any][] = []
    for (const update of Object.values(byId)) {
      const before = entities[update.id]
      if (before === undefined) continue
      const entity = Object.assign({}, before, update.changes)
      const id = idOf(entity, selectId)
      const old = storedId(update.id, entities)
      if (id !== old) {
        delete entities[old]
        const at = changes.added.indexOf(old)
        if (added.delete(old)) {
          if (added.has(id)) changes.added.splice(at, 1)
          else {
            changes.added[at] = id
            added.add(id)
          }
        } else {
          changes.renamed[old] = id
          if (added.delete(id)) changes.added.splice(changes.added.indexOf(id), 1)
        }
      }
      ready.push([id, entity])
    }
    for (const [id, entity] of ready) {
      entities[id] = entity
      if (added.has(id) || updated.has(id)) continue
      updated.add(id)
      changes.updated.push(id)
    }
    return changes
  }
  const upsertMany = (things: Any, state: Any): Changes => {
    const added: Any[] = []
    const keys = new Set<string>()
    const updated: Any[] = []
    for (const entity of listOf(things)) {
      const id = idOf(entity, selectId)
      if (id in state.entities || keys.has(String(id))) updated.push({ id, changes: entity })
      else {
        keys.add(String(id))
        added.push(entity)
      }
    }
    return updateMany(updated, state, addMany(added, state))
  }
  const setAll = (things: Any, state: Any): Changes => {
    state.ids = []
    state.entities = {}
    return setMany(things, state)
  }
  const one = (many: (list: Any, state: Any) => Changes) => (thing: Any, state: Any) => many([thing], state)
  return {
    addOne: one(addMany),
    addMany: (things, state) => addMany(things, state),
    setOne: one(setMany),
    setMany,
    setAll,
    removeOne: one(removeMany),
    removeMany,
    updateOne: one(updateMany),
    updateMany: (updates, state) => updateMany(updates, state),
    upsertOne: one(upsertMany),
    upsertMany
  }
}

function removeIds(state: Any, removed: Any[]): void {
  if (!removed.length || !state.ids.length) return
  const gone = new Set(removed.map(String))
  state.ids = plain(state.ids).filter((id: Any) => !gone.has(String(id)))
}
const isRenamed = ({ renamed }: Changes): boolean => Object.keys(renamed).length > 0

/** New ids go to the end. */
function keepOrder(state: Any, changes: Changes): void {
  removeIds(state, changes.removed)
  if (changes.added.length) state.ids.push(...changes.added)
  if (!isRenamed(changes)) return
  const ids = new Set<Any>()
  for (const id of plain(state.ids)) {
    const now = changes.renamed[id] ?? id
    if (now in state.entities) ids.add(now)
  }
  state.ids = [...ids]
}

/** Where an item goes in a list that is in order: after the ones that are equal to it. */
function placeOf<T>(list: T[], isAfter: (existing: T) => boolean): number {
  let low = 0
  let high = list.length
  while (low < high) {
    const middle = (low + high) >>> 1
    if (isAfter(list[middle] as T)) low = middle + 1
    else high = middle
  }
  return low
}
/** The ids in the order of the entities. */
const sortWith =
  (selectId: Any, compare: Any) =>
  (state: Any, changes: Changes): void => {
    const { added, updated, removed } = changes
    if (!added.length && !updated.length) {
      removeIds(state, removed)
      return
    }
    const before: Any[] = plain(state.ids)
    if (added.length === 1 && !updated.length && !removed.length && !isRenamed(changes)) {
      const item = plain(state.entities[added[0]])
      const at = placeOf(before, (id) => compare(item, plain(state.entities[id])) >= 0)
      state.ids = [...before.slice(0, at), added[0], ...before.slice(at)]
      return
    }
    const entities = plain(state.entities)
    const ids = isRenamed(changes) ? new Set(before.map((id) => changes.renamed[id] ?? id)) : before
    let list: Any[] = []
    for (const id of ids) if (entities[id]) list.push(entities[id])
    if (updated.length) list.sort(compare)
    if (added.length > 16) {
      const merged: Any[] = []
      let i = 0
      for (const item of added.map((id) => entities[id]).sort(compare)) {
        while (i < list.length && compare(item, list[i]) >= 0) merged.push(list[i++])
        merged.push(item)
      }
      while (i < list.length) merged.push(list[i++])
      list = merged
    } else {
      for (const id of added) {
        const item = entities[id]
        list.splice(
          placeOf(list, (existing) => compare(item, existing) >= 0),
          0,
          item
        )
      }
    }
    const after = list.map((entity) => idOf(entity, selectId))
    if (after.length !== before.length || after.some((id, i) => id !== before[i])) state.ids = after
  }

function selectorsOf(selectState: Any, { createSelector = createDraftSafeSelector }: GetSelectorsOptions = {}): Any {
  const create = createSelector as Any
  const selectIds = (state: Any): Any => state.ids
  const selectEntities = (state: Any): Any => state.entities
  const second = (_: Any, value: Any): Any => value
  const byId = (entities: Any, id: Any): Any => entities[id]
  const byIds = (entities: Any, ids: Any[]): Any[] => ids.map((id) => entities[id]).filter((entity) => entity !== undefined)
  const selectAll = create(selectIds, selectEntities, (ids: Any[], entities: Any) => ids.map((id) => entities[id]))
  const selectTotal = create(selectIds, (ids: Any[]) => ids.length)
  const ofRoot = (select: Any): Any => (selectState ? create(selectState, select) : select)
  const entities = ofRoot(selectEntities)
  return {
    selectIds: ofRoot(selectIds),
    selectEntities: entities,
    selectAll: ofRoot(selectAll),
    selectTotal: ofRoot(selectTotal),
    selectById: create(entities, second, byId),
    selectByIds: create(entities, second, byIds)
  }
}

/** The functions of a list of things: const books = createEntityAdapter<Book>(), books.addOne(state, book), books.getSelectors(). */
export function createEntityAdapter<T, Id extends EntityId>(options: WithRequiredProp<EntityAdapterOptions<T, Id>, 'selectId'>): EntityAdapter<T, Id>
export function createEntityAdapter<T extends { id: EntityId }>(options?: Omit<EntityAdapterOptions<T, T['id']>, 'selectId'>): EntityAdapter<T, T['id']>
export function createEntityAdapter(options: Any = {}): Any {
  const { selectId, sortComparer } = { sortComparer: false, selectId: (entity: Any) => entity.id, ...options }
  const order = sortComparer ? sortWith(selectId, sortComparer) : keepOrder
  const adapter: Any = {
    selectId,
    sortComparer,
    getInitialState(extra: Any = {}, entities?: Any) {
      const state = { ids: [], entities: {}, ...extra }
      return entities ? adapter.setAll(state, entities) : state
    },
    getSelectors: selectorsOf
  }
  const operations = operationsOf(selectId)
  /** Changes the draft of a reducer in place, and gives a new state for a state. */
  const operator =
    (operation: (value: Any, state: Any) => Changes) =>
    (state: Any, value: Any): Any => {
      const run = (draft: Any): void => order(draft, operation(isFluxStandardAction(value) ? value.payload : value, draft))
      if (!isDraft(state)) return produce(state, run)
      run(state)
      return state
    }
  for (const name of Object.keys(operations)) adapter[name] = operator(operations[name] as Any)
  const clear = operator((_, state) => (operations.setAll as Any)([], state))
  adapter.removeAll = (state: Any): Any => clear(state, undefined)
  return adapter
}
