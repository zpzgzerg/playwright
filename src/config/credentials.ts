import fs from 'fs-extra';
import path from 'path';

export interface Credentials {
  [site: string]: {
    username?: string;
    password?: string;
    email?: string;
    id?: string;
    [key: string]: string | undefined;
  };
}

export class CredentialsLoader {
  private credentialsPath: string;

  constructor(credentialsPath?: string) {
    this.credentialsPath = credentialsPath || path.join(process.cwd(), 'credentials.json');
  }

  /**
   * 자격증명 파일을 로드합니다.
   * @returns 자격증명 객체
   */
  async loadCredentials(): Promise<Credentials> {
    try {
      if (!(await fs.pathExists(this.credentialsPath))) {
        throw new Error(
          `자격증명 파일이 없습니다: ${this.credentialsPath}\n` +
          `credentials.json.example 파일을 참고하여 credentials.json 파일을 생성해주세요.`
        );
      }

      const content = await fs.readFile(this.credentialsPath, 'utf-8');
      const credentials = JSON.parse(content) as Credentials;
      
      return credentials;
    } catch (error) {
      if (error instanceof SyntaxError) {
        throw new Error(`자격증명 파일 형식이 올바르지 않습니다: ${error.message}`);
      }
      throw error;
    }
  }

  /**
   * 특정 사이트의 자격증명을 가져옵니다.
   * @param site 사이트 URL 또는 키
   * @returns 해당 사이트의 자격증명
   */
  async getCredentialsForSite(site: string): Promise<{ username?: string; password?: string; email?: string; id?: string; [key: string]: string | undefined } | null> {
    const credentials = await this.loadCredentials();
    
    // 정확한 키로 찾기
    if (credentials[site]) {
      return credentials[site];
    }

    // URL에서 도메인 추출하여 찾기
    try {
      const url = new URL(site);
      const domain = url.hostname.replace('www.', '');
      
      // 도메인으로 직접 찾기
      if (credentials[domain]) {
        return credentials[domain];
      }

      // 부분 일치로 찾기
      const matchingKey = Object.keys(credentials).find(key => 
        domain.includes(key) || key.includes(domain)
      );
      
      if (matchingKey) {
        return credentials[matchingKey];
      }
    } catch {
      // URL이 아닌 경우 키로만 찾기
      const matchingKey = Object.keys(credentials).find(key => 
        site.includes(key) || key.includes(site)
      );
      
      if (matchingKey) {
        return credentials[matchingKey];
      }
    }

    return null;
  }

  /**
   * 자격증명 파일이 존재하는지 확인합니다.
   */
  async credentialsExist(): Promise<boolean> {
    return await fs.pathExists(this.credentialsPath);
  }

  /**
   * 자격증명 파일 경로를 반환합니다.
   */
  getCredentialsPath(): string {
    return this.credentialsPath;
  }
}

