import { Injectable, UnauthorizedException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { CreateSessionDto, DeactivateSessionDto } from './dto';
import { RedisService } from '../../redis/redis.service';

@Injectable()
export class SessionService {
  private readonly ttl: number;

  constructor(
    private readonly config: ConfigService,
    private readonly redis: RedisService,
  ) {
    this.ttl = Number(this.config.get<string>('REDIS_SESSION_TTL')) || 300;
  }

  async create(dto: CreateSessionDto): Promise<any> {
    const { id, ip, token } = dto;
    await this.redis.sadd(id, ip);
    await this.redis.expire(id, this.ttl);
    await this.redis.set(`${id}:${ip}`, token, this.ttl);
  }

  async findOne(id: string, ip: string, token: string | null): Promise<void> {
    const store = await this.redis.get(`${id}:${ip}`);
    if (!store || store !== token)
      throw new UnauthorizedException('Sesión finalizada, vuelva a ingresar');
    await Promise.all([
      this.redis.expire(id, this.ttl),
      this.redis.set(`${id}:${ip}`, token, this.ttl),
    ]);
  }

  async findAll(users: any[]): Promise<any> {
    for (const user of users) {
      const ips = await this.redis.smembers(user.id);
      if (!ips.length) {
        user.sessions = null;
        continue;
      }
      const tokens = await Promise.all(
        ips.map(ip => this.redis.get(`${user.id}:${ip}`)),
      );
      const activeIps = ips.filter((_, index) => tokens[index]);
      for (const ip of ips.filter((_, index) => !tokens[index])) {
        await this.redis.srem(user.id, ip);
      }
      user.sessions = activeIps;
    }
    return users;
  }

  async deactivate(dto: DeactivateSessionDto): Promise<any> {
    const { user_id, ip } = dto;
    await this.redis.delete(`${user_id}:${ip}`);
    await this.redis.srem(user_id, ip);
    return { success: true };
  }

  async deactivateAll(id: string): Promise<void> {
    const ips = await this.redis.smembers(id);
    if (!ips.length) return;
    const sessionKeys = ips.map((ip) => `${id}:${ip}`);
    await this.redis.rmembers(sessionKeys);
    for (const ip of ips) await this.redis.srem(id, ip);
  }

  async getActiveIps(id: string): Promise<string[]> {
    const ips = await this.redis.smembers(id);
    const activeIps: string[] = [];
    for (const ip of ips) {
      if (await this.redis.get(`${id}:${ip}`)) activeIps.push(ip);
      else await this.redis.srem(id, ip);
    }
    return activeIps;
  }
}
