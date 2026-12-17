import { provideZoneChangeDetection } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { DarkThemeService, LIGHT_THEME, SRC_GENERATOR_SERVICE } from '@irohalab/deneb-ui';
import { of } from 'rxjs';
import { Bangumi, Episode } from '../../entity';
import { MultiFormatGenerateSrcService } from '../../MultiFormatGenerateSrcService';
import { BangumiCard } from './bangumi-card.component';

describe('BangumiCard', () => {
    let fixture: ComponentFixture<BangumiCard>;
    let card: HTMLElement;

    beforeEach(async () => {
        await TestBed.configureTestingModule({
            imports: [BangumiCard],
            providers: [
                provideZoneChangeDetection(),
                provideRouter([]),
                {provide: DarkThemeService, useValue: {themeChange: of(LIGHT_THEME)}},
                {provide: SRC_GENERATOR_SERVICE, useClass: MultiFormatGenerateSrcService}
            ]
        }).compileComponents();
        fixture = TestBed.createComponent(BangumiCard);
        fixture.componentRef.setInput('isInit', true);
        card = fixture.nativeElement;
    });

    function render(fields: Partial<Bangumi>) {
        fixture.componentRef.setInput('bangumi', Object.assign(new Bangumi(), {
            id: 'show',
            name: 'Original',
            coverImage: {url: '/assets/icon/favicon-32x32.png', width: 32, height: 32}
        }, fields));
        fixture.detectChanges();
    }

    function episode(type: Episode['type']): Episode {
        return Object.assign(new Episode(), {type});
    }

    it('counts only regular episodes and clears the count when a row is reused without episodes', () => {
        render({eps: 0, episodes: [episode(0), episode(1), episode(0)]});
        expect(card.querySelector('.episode-count')?.textContent.trim()).toBe('2 话');

        render({eps: 0});
        expect(card.querySelector('.episode-count')).toBeNull();
    });

    it('omits the episode count for specials alone', () => {
        render({episodes: [episode(1)]});
        expect(card.querySelector('.episode-count')).toBeNull();
    });

    it('shows both Sunday encodings and leaves out a missing weekday', () => {
        for (const airWeekday of [0, 7]) {
            render({airWeekday, airDate: '2026-10-04'});
            expect(card.querySelector('.metadata')?.textContent).toContain('星期日');
        }
        render({airDate: '2026-10-04'});
        expect(card.querySelector('.weekday')).toBeNull();
    });
});
