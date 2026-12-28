// extract.ts는 Next가 넣어 주는 require를 씁니다. 테스트에서는 같은 것을 여기서 만들어 줍니다.
import { createRequire } from 'node:module';
globalThis.require = createRequire(import.meta.url);
