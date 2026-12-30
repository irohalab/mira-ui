import {
  AfterViewInit,
  Component,
  ElementRef,
  EventEmitter,
  Input,
  OnChanges,
  OnInit,
  Output, SimpleChanges,
  ViewChild,
  ChangeDetectionStrategy
} from '@angular/core';
import { Edge, Node, GraphComponent } from '@swimlane/ngx-graph';
import { ActionType } from '../../../entity/action-type';
import { ProfileType } from '../../../entity/ProfileType';
import { ExtractSource } from '../../../entity/ExtractSource';
import { ExtractTarget } from '../../../entity/ExtractTarget';
import { getRemPixel } from '../../../../helpers/dom';
import { Vertex } from '../../../entity/Vertex';
import { NgClass } from '@angular/common';
import { DARK_THEME, DarkThemeService } from '@irohalab/deneb-ui';
import { Subscription } from 'rxjs';

const GRAPH_HEIGHT = getRemPixel(30);

@Component({
    selector: 'vertex-graph',
    templateUrl: './vertex-graph.html',
    styleUrls: ['./vertex-graph.less'],
    changeDetection: ChangeDetectionStrategy.Eager,
    imports: [GraphComponent, NgClass]
})
export class VertexGraphComponent implements AfterViewInit, OnInit, OnChanges {
    readonly eActionType = ActionType;
    readonly eProfileType = ProfileType;
    readonly eExtractSource = ExtractSource;
    readonly eExtractTarget = ExtractTarget;
    private _timerOfDimensionDetect: number;
    private _subscription = new Subscription();

    isDarkTheme: boolean;

    graphViewDimension: [number, number];

    nodes: Node[];
    edges: Edge[];
    hasTranslation = false;

    @Input()
    vertices: Vertex[];

    @Output()
    nodeSelected = new EventEmitter<string>();

    selectedNodeId: string;

    readonly nodeHeightDict: {[key: string]: number} = {
        [ActionType.Convert]: 120,
        [ActionType.Extract]: 120,
        [ActionType.Validate]: 80,
        [ActionType.TranslateSubtitle]: 80,
    }

    getNodeHeight(vertex: Vertex): number {
        if (vertex.actionType === ActionType.Convert && (vertex.action as any)?.profile === ProfileType.ImageSubtitle) {
            return 165;
        }
        return this.nodeHeightDict[vertex.actionType];
    }

    readonly nodeIconClassDict: {[key: string]: string} = {
        [ActionType.Convert]: 'cogs',
        [ActionType.Extract]: 'envelope outline open',
        [ActionType.Validate]: 'flag checkered',
        [ActionType.TranslateSubtitle]: 'language'
    }

    @ViewChild('graphContainer') vertexGraphContainer: ElementRef;

    constructor(private _darkThemeService: DarkThemeService) {
    }

    ngOnChanges(changes: SimpleChanges): void {
        if(!changes['vertices'].isFirstChange()) {
            this.buildGraph();
        }
    }

    ngOnInit(): void {
        this._subscription.add(
            this._darkThemeService.themeChange
                .subscribe(theme => { this.isDarkTheme = theme === DARK_THEME; })
        );
        this.buildGraph();
    }

    ngAfterViewInit(): void {
        this.detectDimension();
    }

    unselectAnything(): void {
        this.selectedNodeId = null;
        this.nodeSelected.emit(null);
    }

    selectNode(nodeId: string, event: Event): void {
        event.preventDefault();
        event.stopPropagation();
        this.selectedNodeId = nodeId;
        this.nodeSelected.emit(nodeId);
    }

    private buildGraph(): void {
        if (this.vertices) {
            this.edges = [];
            const translations = new Set(this.vertices.filter(v => v.actionType === ActionType.TranslateSubtitle).map(v => v.id));
            this.hasTranslation = translations.size > 0;
            this.nodes = this.vertices.map(vertex => {
                const label = vertex.actionType === ActionType.TranslateSubtitle ? 'TranslateSubtitle' : vertex.actionType;
                const node = {
                    id: vertex.id,
                    label: `${label} #${vertex.id.substring(0, 4)}`,
                    data: vertex
                } as Node;
                if (vertex.upstreamVertexIds && vertex.upstreamVertexIds.length > 0) {
                    for(const vxId of vertex.upstreamVertexIds) {
                        this.edges.push({
                            source: vxId,
                            target: vertex.id,
                            label: translations.has(vxId) && vertex.actionType === ActionType.Validate ? 'Wait only' : ''
                        });
                    }
                }
                return node;
            });
        }
    }

    private detectDimension(): void {
        this._timerOfDimensionDetect = window.setTimeout(() => {
            const containerEl = this.vertexGraphContainer.nativeElement as HTMLElement;
            let {width} = containerEl.getBoundingClientRect();
            if (width) {
                this.graphViewDimension = [width, GRAPH_HEIGHT];
            } else {
                this.detectDimension();
            }
        }, 100);
    }
}
