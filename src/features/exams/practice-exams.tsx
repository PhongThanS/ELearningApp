import { useState } from 'react';
import { useTranslation } from 'react-i18next';

import { ExamCard } from '@/components/exam-card';
import { PagedList } from '@/components/paged-list';
import type { StudentExamItem } from '@/lib/api/types';
import { useDebouncedValue } from '@/lib/use-debounced-value';
import { SearchBox } from './search-box';

const keyOf = (exam: StudentExamItem) => exam.examId;

/** Đoạn "Đề luyện": phân trang và tìm ở server. */
export function PracticeExams({ onOpen }: { onOpen: (examId: string) => void }) {
  const { t } = useTranslation();
  const [keyword, setKeyword] = useState('');
  const search = useDebouncedValue(keyword.trim());

  return (
    <PagedList<StudentExamItem>
      url="/student/exams"
      filters={{ kind: 'PRACTICE', keyword: search }}
      keyOf={keyOf}
      renderItem={(exam) => <ExamCard exam={exam} onOpen={onOpen} />}
      header={<SearchBox value={keyword} onChange={setKeyword} placeholder={t('exam.searchPractice')} />}
      empty={
        search
          ? { message: t('exam.noMatch'), action: { label: t('common.viewAll'), onPress: () => setKeyword('') } }
          : { message: t('exam.emptyPractice') }
      }
    />
  );
}
