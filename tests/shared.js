// Loaded before every suite. Lets a test name a zone by its number, and read results by it.
{
  const start = Z.game.start, settle = Z.ui.settle;
  Z.game.start = (level, ...rest) => start(typeof level === 'number' ? Z.LEVELS[level] : level, ...rest);
  Z.ui.settle = result => settle({ level: Z.LEVELS[result.index], ...result });
}
