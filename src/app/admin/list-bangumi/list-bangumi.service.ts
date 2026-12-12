import { Injectable } from '@angular/core';

@Injectable({
    providedIn: 'root'
})
export class ListBangumiService {
    scrollPosition: number;
    orderBy: string = 'createTime';
    sort: string = 'desc';
    type: string = 'anime';
    isMovie: boolean = false;
}
