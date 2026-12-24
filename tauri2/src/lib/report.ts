import { t } from '@/lib/i18n'

const REPOSITORY = 'https://github.com/ChoiGyber/MyImgViewer'

/** 파일 이름, 경로, 사용자 정보는 넣지 않는다. */
export function createIssueUrl(appVersion: string, system: string): string {
  const body = [
    `<!-- ${t('보안 취약점은 여기에 적지 말고 비공개로 신고해 주세요.')} ${REPOSITORY}/security/advisories/new -->`,
    `### ${t('어떤 문제가 있나요?')}`,
    '',
    `### ${t('다시 일으키는 방법')}`,
    '',
    `### ${t('사용 환경')}`,
    `- MyImgViewer ${appVersion}`,
    `- ${system}`
  ].join('\n')
  return `${REPOSITORY}/issues/new?${new URLSearchParams({ body })}`
}
