# 영상 스타일 순차 검수

기준은 Animation main 3085acb07a176d6c45d9bf674e8026a79b9eaa5f와 기존 통합 원장입니다.
49종을 원래 6개 우선순위 묶음에 맞춰 대조했습니다. 자세한 참조, 연출 제안, 다음 검수 항목은 style-sequence-qa-20261218.json에 있습니다.

## 이번 범위

- 1순위 6종에 각 2개 주제, 총 12개 무음 기술 프리뷰를 만들고 전체 디코딩과 샘플 프레임을 검토했습니다.
- WHITEBOARD_LIVE_DRAW는 기존 하위 모듈의 손 그림을 재사용했습니다. 인쇄 문구와 화면 안에서 끝나는 손목, 고정된 손 모양은 개선 대상입니다. 실사 손과 음성 동기는 확인하지 않았습니다.
- SKETCH는 선과 명암이 누적되는 후보입니다. 선 밀도와 장면의 풍부함은 추가 시각 검토가 필요합니다.
- BLUE_TIE는 기존 선택기의 깨진 SVG 데이터와 사각형 속성을 수정한 후보입니다. 원본 색과 형태를 바탕으로 복구를 추론했습니다.
- RED_TIE_TEDDY의 기존 그림에는 넥타이가 없습니다. 검토용 프리뷰에서 기존 빨간 넥타이를 별도 소품으로 합성했습니다.
- WATERCOLOR는 층별 안료·종이 질감 프리뷰입니다. 실제 수채화 붓질 재현은 추가 검토 대상입니다.
- MIXED_MEDIA는 CC0 사진과 사진 좌표에 맞춘 선을 합성했습니다. 사진은 정지 이미지이며 실영상 합성은 확인하지 않았습니다.

이 결과는 운영 승인과 연결되지 않았습니다. 나머지 43종은 원장과 참조, 연출 제안만 대조했습니다. 개별 렌더 합격으로 기록하지 않았습니다.

## 씬별 인계 후보

sceneRenderHandoff는 단일·하이브리드·공간 방법과 씬 시간, 기존 승인 씬, 출처 계보를 검사합니다. 공간 씬은 기존 76_ASSET_PACK_FACTORY의 UNREAL_ASSET_TO_SPACE_BRIDGE를 참조합니다. 공간 조립과 메타휴먼 작업에 맞는 기존 계약을 표시하며 실제 작업이나 GPU 실행권을 발행하지 않습니다.

기존 브이튜브 수집기, 실제 타임코드·권리, 플랫폼 소비 연결과 사용자 시각·음성 검수는 운영 적용 전 확인이 필요합니다. 실행 중인 Dot 작업과 예약은 변경하지 않았습니다.

## 재현

Python 3, Pillow, NumPy, FFmpeg/ffprobe와 캐릭터 미리보기용 Inkscape가 필요합니다. 화이트보드 미리보기는 기존 vendor/srt-whiteboard-animation 하위 모듈을 사용합니다.

    python3 -m unittest discover -s tests -v
    node --experimental-strip-types --test tests/sceneRenderHandoff.test.ts
    python3 qa/style01_hand_preview.py --output /tmp/style01
    python3 qa/verify_style01_hand.py --input /tmp/style01 --output /tmp/style01-check
    python3 config/style02-sketch-candidate.py --output /tmp/style02
    python3 qa/verify_sketch_render.py /tmp/style02
    python3 qa/character_style_preview.py --output /tmp/characters
    python3 qa/style_watercolor_preview.py --output /tmp/watercolor
    python3 qa/style_mixed_media_preview.py --output /tmp/mixed

Node 시험은 타입 제거를 지원하는 Node 24에서 실행했습니다. 해당 브리지와 기존 라우터는 TypeScript 5.8 엄격 검사를 별도 통과했습니다. 전체 앱 빌드와 운영 소비는 미확인입니다.

## 자료

혼합 사진의 원본 출처와 CC0 근거는 mixed_media_sources.json에 기록했습니다. 손 그림은 기존 하위 모듈의 MIT 라이선스와 출처를 따릅니다.
