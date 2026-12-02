'use strict';

const DEFAULT_REPOSITORY = 'auqgesttdev/American-Hood';

function safePart(value) {
  return String(value || '').replace(/[^a-zA-Z0-9._-]/g, '-').slice(0, 80) || 'unknown';
}

async function putGithubFile({ token, repository, branch, path, content, message }) {
  const apiPath = path.split('/').map(encodeURIComponent).join('/');
  const response = await fetch('https://api.github.com/repos/' + repository + '/contents/' + apiPath, {
    method: 'PUT',
    headers: {
      Authorization: 'Bearer ' + token,
      Accept: 'application/vnd.github+json',
      'X-GitHub-Api-Version': '2022-11-28',
      'Content-Type': 'application/json',
      'User-Agent': 'American-Hood-Free-QA'
    },
    body: JSON.stringify({ message, content: Buffer.from(content).toString('base64'), branch })
  });
  const payload = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(payload.message || ('GitHub HTTP ' + response.status));
  return payload;
}

async function uploadQaReport({ report, screenshot }) {
  const token = process.env.GITHUB_REPORT_TOKEN || '';
  if (!token) return { configured: false, uploaded: false, message: 'Добавь GITHUB_REPORT_TOKEN в переменные Render для автоматической доставки' };

  const repository = process.env.GITHUB_REPORT_REPO || DEFAULT_REPOSITORY;
  const branch = process.env.GITHUB_REPORT_BRANCH || 'main';
  if (!/^[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+$/.test(repository)) {
    return { configured: true, uploaded: false, message: 'Некорректное имя GitHub-репозитория' };
  }

  const stamp = new Date(report.generatedAt || Date.now()).toISOString().replace(/[:.]/g, '-');
  const build = safePart(report.gameBuild || 'unknown');
  const base = 'qa-reports/inbox/' + stamp + '-' + build;
  const jsonPath = base + '.json';
  const imagePath = base + '.jpg';
  report.reportId = stamp + '-' + build;
  report.repositoryPath = jsonPath;
  report.screenshotRepositoryPath = null;

  const links = {};
  const errors = [];
  if (screenshot) {
    try {
      await putGithubFile({ token, repository, branch, path: imagePath, content: screenshot, message: 'QA evidence: ' + report.reportId + ' screenshot' });
      report.screenshotRepositoryPath = imagePath;
      links.screenshot = 'https://github.com/' + repository + '/blob/' + branch + '/' + imagePath;
    } catch (error) { errors.push('Скриншот: ' + error.message); }
  }
  try {
    await putGithubFile({ token, repository, branch, path: jsonPath, content: JSON.stringify(report, null, 2), message: 'QA report: ' + report.reportId });
    links.report = 'https://github.com/' + repository + '/blob/' + branch + '/' + jsonPath;
  } catch (error) { errors.push('JSON-отчёт: ' + error.message); }

  return {
    configured: true, uploaded: !!links.report, repository,
    reportPath: links.report ? jsonPath : null,
    screenshotPath: links.screenshot ? imagePath : null,
    reportUrl: links.report || null, screenshotUrl: links.screenshot || null,
    message: errors.length ? errors.join(' | ') : 'Отчёт автоматически отправлен в GitHub'
  };
}

module.exports = { uploadQaReport };
