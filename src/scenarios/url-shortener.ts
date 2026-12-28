import type { Condition, DiagramDefinition } from '../types'

const atLeast = (value: number): Condition => ({ var: 'users', op: '>=', value })
const below = (value: number): Condition => ({ var: 'users', op: '<', value })
const both = (...conditions: Condition[]): Condition => ({ all: conditions })

export const urlShortener: DiagramDefinition = {
  id: 'url-shortener',
  title: 'URL Shortener',
  description:
    'Design a URL shortener that scales from a single box to millions of users. Drag the Users slider to watch the architecture evolve at each scale milestone; tick Custom Alias to see what guaranteed-unique keys require.',
  states: [
    {
      id: 'users',
      type: 'number',
      label: 'Users',
      min: 100,
      max: 1_000_000,
      step: 100,
      default: 100,
      scale: 'log',
      thresholds: [
        { value: 1_000, label: '1k' },
        { value: 10_000, label: '10k' },
        { value: 100_000, label: '100k' },
        { value: 1_000_000, label: '1M' },
      ],
    },
    { id: 'customAlias', type: 'boolean', label: 'Custom Alias', default: false },
  ],
  components: [
    { id: 'client', type: 'client', label: 'Client', sublabel: 'Web / Mobile' },
    { id: 'app', type: 'service', label: 'App Server', sublabel: 'Node.js' },
    { id: 'db', type: 'sql', label: 'PostgreSQL', sublabel: 'URL store', showIf: below(1_000_000) },
    {
      id: 'shards',
      type: 'sql',
      label: 'Sharded PostgreSQL',
      sublabel: 'hash(key) % 4',
      count: 4,
      showIf: atLeast(1_000_000),
    },
    { id: 'lb', type: 'lb', label: 'Load Balancer', sublabel: 'nginx', showIf: atLeast(1_000) },
    {
      id: 'cache',
      type: 'cache',
      label: 'Redis Cache',
      sublabel: 'hot reads',
      showIf: both(atLeast(10_000), below(1_000_000)),
    },
    {
      id: 'cache-cluster',
      type: 'cache',
      label: 'Cache Cluster',
      sublabel: 'sharded',
      count: 3,
      showIf: atLeast(1_000_000),
    },
    { id: 'replicas', type: 'sql', label: 'Read Replicas', sublabel: 'read scaling', count: 3, showIf: atLeast(100_000) },
    { id: 'gateway', type: 'gateway', label: 'API Gateway', sublabel: 'routing / auth', showIf: atLeast(100_000) },
    { id: 'rate-limit', type: 'rate-limit', label: 'Rate Limiter', sublabel: 'token bucket', showIf: atLeast(100_000) },
    { id: 'kafka', type: 'queue', label: 'Kafka', sublabel: 'click events', showIf: atLeast(1_000_000) },
    { id: 'analytics', type: 'service', label: 'Analytics Service', sublabel: 'consumer', showIf: atLeast(1_000_000) },
    { id: 'kgs', type: 'service', label: 'KGS', sublabel: 'Key Generation Service', showIf: { var: 'customAlias', op: '==', value: true } },
  ],
  edges: [
    { id: 'e-client-app', source: 'client', target: 'app', kind: 'sync', domain: 'traffic', showIf: below(1_000) },
    {
      id: 'e-client-lb',
      source: 'client',
      target: 'lb',
      kind: 'sync',
      domain: 'traffic',
      showIf: both(atLeast(1_000), below(100_000)),
    },
    { id: 'e-client-gw', source: 'client', target: 'gateway', kind: 'sync', domain: 'traffic', showIf: atLeast(100_000) },
    {
      id: 'e-gw-rl',
      source: 'gateway',
      target: 'rate-limit',
      kind: 'sync',
      domain: 'auth',
      label: 'throttle',
      showIf: atLeast(100_000),
    },
    { id: 'e-gw-lb', source: 'gateway', target: 'lb', kind: 'sync', domain: 'traffic', showIf: atLeast(100_000) },
    { id: 'e-lb-app', source: 'lb', target: 'app', kind: 'sync', domain: 'traffic', showIf: atLeast(1_000) },
    { id: 'e-app-db', source: 'app', target: 'db', kind: 'sync', domain: 'data', label: 'read / write', showIf: below(1_000_000) },
    { id: 'e-app-shards', source: 'app', target: 'shards', kind: 'sync', domain: 'data', label: 'read / write', showIf: atLeast(1_000_000) },
    {
      id: 'e-db-replicas',
      source: 'db',
      target: 'replicas',
      kind: 'sync',
      domain: 'data',
      label: 'replication',
      showIf: both(atLeast(100_000), below(1_000_000)),
    },
    { id: 'e-shards-replicas', source: 'shards', target: 'replicas', kind: 'sync', domain: 'data', label: 'replication', showIf: atLeast(1_000_000) },
    { id: 'e-app-cache', source: 'app', target: 'cache', kind: 'sync', domain: 'data', showIf: both(atLeast(10_000), below(1_000_000)) },
    { id: 'e-cache-db', source: 'cache', target: 'db', kind: 'sync', domain: 'data', label: 'miss', showIf: both(atLeast(10_000), below(1_000_000)) },
    { id: 'e-app-cache-cluster', source: 'app', target: 'cache-cluster', kind: 'sync', domain: 'data', showIf: atLeast(1_000_000) },
    { id: 'e-app-kafka', source: 'app', target: 'kafka', kind: 'async', domain: 'events', label: 'publish click', showIf: atLeast(1_000_000) },
    { id: 'e-kafka-analytics', source: 'kafka', target: 'analytics', kind: 'async', domain: 'events', showIf: atLeast(1_000_000) },
    { id: 'e-app-kgs', source: 'app', target: 'kgs', kind: 'sync', domain: 'data', label: 'allocate key', showIf: { var: 'customAlias', op: '==', value: true } },
  ],
  notes: [
    {
      id: 'n-1k',
      condition: atLeast(1_000),
      text: 'One box stops keeping up → add a Load Balancer and scale app servers horizontally. Stateless app tier first.',
    },
    {
      id: 'n-10k',
      condition: atLeast(10_000),
      text: 'Shorteners are read-heavy (~100:1) → cache short→long URL mappings in Redis; misses fall through to the DB.',
    },
    {
      id: 'n-100k',
      condition: atLeast(100_000),
      text: 'Protect the origin: an API Gateway fronts routing/auth with a Rate Limiter; read replicas scale DB reads.',
    },
    {
      id: 'n-1m',
      condition: atLeast(1_000_000),
      text: 'Single instances saturate → shard PostgreSQL (hash of the short key), cluster the cache, and move click analytics off the write path into Kafka.',
    },
    {
      id: 'n-alias',
      condition: { var: 'customAlias', op: '==', value: true },
      text: 'Custom aliases must be unique and un-guessable → a Key Generation Service pre-allocates key ranges (guarded by a mutex/DB transaction).',
    },
  ],
}
