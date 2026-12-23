import { provideHttpClient, withXhr } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { provideZoneChangeDetection } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { DarkThemeService, LIGHT_THEME, UIDialog, UIToast } from '@irohalab/deneb-ui';
import { provideApi } from '@irohalab/mira-sdk-angular';
import { of } from 'rxjs';
import { environment } from '../../../environments/environment';
import { Bangumi } from '../../entity';
import { Favorite } from '../../entity/Favorite';
import { FavoriteStatus } from '../../entity/FavoriteStatus';
import { FavoriteService } from '../favorite.service';
import { FavoriteChooser } from './favorite-chooser.component';

describe('FavoriteChooser', () => {
    let fixture: ComponentFixture<FavoriteChooser>;
    let chooser: HTMLElement;
    let http: HttpTestingController;
    let openDialog: jasmine.Spy;
    let bangumi: Bangumi;

    beforeEach(async () => {
        openDialog = jasmine.createSpy('open');
        await TestBed.configureTestingModule({
            imports: [FavoriteChooser],
            providers: [
                provideZoneChangeDetection(),
                provideHttpClient(withXhr()),
                provideHttpClientTesting(),
                provideApi('/catalog'),
                {provide: DarkThemeService, useValue: {themeChange: of(LIGHT_THEME)}},
                {provide: UIDialog, useValue: {open: openDialog}},
                {provide: UIToast, useValue: {makeText: () => ({})}}
            ]
        }).compileComponents();
        http = TestBed.inject(HttpTestingController);
        fixture = TestBed.createComponent(FavoriteChooser);
        chooser = fixture.nativeElement;
        bangumi = Object.assign(new Bangumi(), {id: 'show', itemId: 'item', type: 'anime'});
        fixture.componentRef.setInput('bangumi', bangumi);
    });

    afterEach(() => http.verify());

    it('shows an embedded review and clears it when switching to a rating-only title', async () => {
        bangumi.favorite = Object.assign(new Favorite(), {
            status: FavoriteStatus.WATCHED, rating: 8, reviewComment: 'Great ending'
        });
        fixture.detectChanges();
        await fixture.whenStable();

        expect(chooser.querySelector('my-review .rating-score')?.textContent.trim()).toBe('8.0');
        expect(chooser.querySelector('my-review .review-text')?.textContent.trim()).toBe('Great ending');

        fixture.componentRef.setInput('bangumi', {id: 'next', favorite: {status: FavoriteStatus.WATCHING, rating: 6}});
        fixture.detectChanges();
        await fixture.whenStable();
        expect(chooser.querySelector('.review-text')).toBeNull();
        expect(chooser.querySelector('.rating-score')?.textContent.trim()).toBe('6.0');
    });

    it('loads the review for a summary, keeps the local favorite for editing and refreshes after a summary-only save', async () => {
        const summary = {id: 'local', externalFavoriteId: 'remote', status: FavoriteStatus.WATCHED};
        bangumi.favorite = Object.assign(new Favorite(), summary);
        fixture.detectChanges();
        expect(chooser.querySelector('.no-review-hint')).toBeNull();
        http.expectOne({method: 'GET', url: '/catalog/favorite/remote'}).flush({
            data: {id: 'remote', status: 'Watching', rating: 8, reviewComment: 'Great ending'}
        });
        fixture.detectChanges();
        await fixture.whenStable();
        expect(chooser.querySelector('.rating-score')?.textContent.trim()).toBe('8.0');
        expect(chooser.querySelector('.review-text')?.textContent.trim()).toBe('Great ending');

        const editor: {bangumi?: Bangumi} = {};
        const edit = {status: FavoriteStatus.WATCHED, rating: 9, reviewComment: 'Even better on rewatch'};
        openDialog.and.returnValue({componentInstance: editor, afterClosed: () => of(edit)});
        chooser.querySelector<HTMLElement>('.edit-button').click();
        expect(editor.bangumi.favorite).toEqual(jasmine.objectContaining({
            ...summary, rating: 8, reviewComment: 'Great ending'
        }));
        http.expectOne({method: 'POST', url: `${environment.resourceProvider}/favorite`}).flush(summary);
        http.expectOne({method: 'GET', url: '/catalog/favorite/remote'}).flush({data: edit});
        fixture.detectChanges();
        await fixture.whenStable();
        expect(chooser.querySelector('.rating-score')?.textContent.trim()).toBe('9.0');
        expect(chooser.querySelector('.review-text')?.textContent.trim()).toBe(edit.reviewComment);
    });

    it('cancels a previous lookup and uses the new item ID when there is no external favorite ID', async () => {
        bangumi.favorite = Object.assign(new Favorite(), {externalFavoriteId: 'old'});
        fixture.detectChanges();
        const previous = http.expectOne('/catalog/favorite/old');

        fixture.componentRef.setInput('bangumi', {id: 'next', itemId: 'next-item', favorite: {id: 'new'}});
        fixture.detectChanges();
        expect(previous.cancelled).toBeTrue();
        http.expectOne({method: 'GET', url: '/catalog/favorite/main/next-item'}).flush({reviewComment: 'No score yet'});
        fixture.detectChanges();
        await fixture.whenStable();
        expect(chooser.querySelector('.review-text')?.textContent.trim()).toBe('No score yet');
        expect(chooser.querySelectorAll('.star.icon:not(.outline)').length).toBe(0);
    });

    it('distinguishes a failed lookup from a missing catalog favorite and allows retry', () => {
        bangumi.favorite = Object.assign(new Favorite(), {id: 'local', status: FavoriteStatus.WATCHING});
        fixture.detectChanges();
        http.expectOne('/catalog/favorite/main/item').flush({message: 'Offline'}, {status: 502, statusText: 'Bad Gateway'});
        fixture.detectChanges();
        expect(chooser.querySelector('[role="alert"]')).not.toBeNull();
        expect(chooser.querySelector('.no-review-hint')).toBeNull();

        chooser.querySelector<HTMLButtonElement>('.my-review button').click();
        http.expectOne('/catalog/favorite/main/item').flush(null, {status: 404, statusText: 'Not Found'});
        fixture.detectChanges();
        expect(chooser.querySelector('[role="alert"]')).toBeNull();
        expect(chooser.querySelector('.no-review-hint')).not.toBeNull();
    });

    it('shows a rating-only favorite when added and hides the review when removed', () => {
        const changes = TestBed.inject(FavoriteService).favoriteChanged;
        fixture.detectChanges();
        expect(chooser.querySelector('my-review')).toBeNull();

        const favorite = Object.assign(new Favorite(), {
            id: 'fav', bangumi, status: FavoriteStatus.WATCHING, rating: 7
        });
        changes.emit({id: 1, op: 'change', favorite});
        fixture.detectChanges();
        expect(chooser.querySelector('my-review .rating-score')?.textContent.trim()).toBe('7.0');
        expect(chooser.querySelector('my-review .no-review-hint')).not.toBeNull();

        changes.emit({id: 2, op: 'remove', favorite: {id: favorite.id}});
        fixture.detectChanges();
        expect(chooser.querySelector('my-review')).toBeNull();
    });
});
