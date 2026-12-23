import { loadConfig } from './app.config';

describe('loadConfig', () => {
  it('uses defaults', () => {
    expect(loadConfig({})).toEqual({ port: 3000, seed: false });
  });

  it('reads PORT and SEED', () => {
    expect(loadConfig({ PORT: '8080', SEED: 'true' })).toEqual({ port: 8080, seed: true });
  });

  it.each([[{ PORT: 'abc' }], [{ PORT: '70000' }], [{ SEED: 'yes' }]])('fails fast on %j', (env) => {
    expect(() => loadConfig(env)).toThrow(/Invalid configuration/);
  });
});
