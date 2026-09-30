const number = (value, fallback = 0) => value != null && Number.isFinite(Number(value)) ? Number(value) : fallback;
export function normalizeAchievements(input = []) {
    const used = new Set();
    return (Array.isArray(input) ? input : []).filter(item => item && typeof item.id === 'string' &&
        item.id && !used.has(item.id) && used.add(item.id)).map(item => {
        const oneTime = item.type === 'one-time';
        const maxLevel = oneTime ? 0 : Math.max(1, Math.floor(number(item.maxLevel, item.thresholds?.length || 1)));
        const currentLevel = oneTime ? 0 : Math.max(0, Math.min(maxLevel, Math.floor(number(item.currentLevel))));
        const currentValue = Math.max(0, number(item.currentValue));
        const completed = oneTime ? item.state === 'unlocked' : currentLevel === maxLevel;
        const unlocked = oneTime ? completed : currentLevel > 0;
        const progress = oneTime ? null : completed ? 1 : Math.max(0, Math.min(1, number(item.progress)));
        return { ...item, type:oneTime ? 'one-time' : 'progressive', maxLevel, currentLevel,
            currentValue, completed, unlocked, progress,
            nextThreshold:completed || oneTime ? null : Math.max(0, number(item.nextThreshold, item.thresholds?.[currentLevel] || 0)),
            state:completed ? 'completed' : oneTime ? 'locked' :
                currentLevel > 0 || currentValue > 0 || progress > 0 ? 'in-progress' : 'not-started',
            icon:/^fa-(?:solid|regular) fa-[a-z0-9-]+$/.test(item.icon || '') ? item.icon : 'fa-solid fa-trophy' };
    });
}
export function summarizeAchievements(items) {
    return { unlocked:items.filter(item => item.unlocked).length,
        inProgress:items.filter(item => item.state === 'in-progress').length };
}
export function filterAchievements(items, filter) {
    return items.filter(item => filter === 'completed' ? item.completed :
        filter === 'progress' ? item.state === 'in-progress' : true);
}
