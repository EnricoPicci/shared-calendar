import { resolveRole } from '../src/index';

// The four combinations of the groups `admin` and `user`.
describe('resolveRole', () => {
  it.each([
    [['admin'], 'admin'],
    [['user'], 'user'],
    [['admin', 'user'], 'admin'],
    [['user', 'admin'], 'admin'],
    [[], null],
    [['other'], null],
  ])('groups %j resolve to %s', (groups, role) => {
    expect(resolveRole(groups)).toBe(role);
  });
});
