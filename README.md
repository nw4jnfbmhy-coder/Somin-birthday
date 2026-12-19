# To. 소민 — 생일 축하 웹사이트

## 실행
```bash
npm install
npm run dev        # 개발 서버 (http://localhost:5173)
```

## 배포용 빌드
```bash
npm run build      # dist/ 폴더 생성 → 아무 정적 호스팅에 업로드
npm run preview    # 빌드 결과 확인 (http://localhost:4173)
```

## 사용법
빛나는 초를 순서대로(작은 초 1~6 → 가운데 큰 초) 눌러 불을 끄면 편지가 나타남.
편지 원문은 `src/letters.js`.
