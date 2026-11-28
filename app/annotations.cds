using SalesOrderReportService as service from '../srv/service';

// ---------------------------------------------------------------- labels (i18n en/de) & common
annotate service.SalesOrders with @(
  odata.draft.enabled: false,
  Common.SemanticKey: [SalesOrder],
  UI.HeaderInfo: {
    TypeName: '{i18n>SalesOrder}', TypeNamePlural: '{i18n>SalesOrders}',
    Title: { Value: SalesOrder }, Description: { Value: SoldToPartyName }
  }
) {
  SalesOrder                 @title: '{i18n>SalesOrder}' @Common.IsDigitSequence;
  SalesOrderType             @title: '{i18n>OrderType}'  @Common.Text: OrderTypeText @Common.TextArrangement: #TextFirst
                             @Common.ValueList: { CollectionPath: 'SalesOrderTypes', Parameters: [
                               { $Type: 'Common.ValueListParameterInOut', LocalDataProperty: SalesOrderType, ValueListProperty: 'SalesOrderType' },
                               { $Type: 'Common.ValueListParameterDisplayOnly', ValueListProperty: 'Name' }] };
  SalesOrganization          @title: '{i18n>SalesOrganization}'
                             @Common.ValueList: { CollectionPath: 'SalesOrganizations', Parameters: [
                               { $Type: 'Common.ValueListParameterInOut', LocalDataProperty: SalesOrganization, ValueListProperty: 'SalesOrganization' },
                               { $Type: 'Common.ValueListParameterDisplayOnly', ValueListProperty: 'Name' }] };
  DistributionChannel        @title: '{i18n>DistributionChannel}'
                             @Common.ValueList: { CollectionPath: 'DistributionChannels', Parameters: [
                               { $Type: 'Common.ValueListParameterInOut', LocalDataProperty: DistributionChannel, ValueListProperty: 'DistributionChannel' },
                               { $Type: 'Common.ValueListParameterDisplayOnly', ValueListProperty: 'Name' }] };
  OrganizationDivision       @title: '{i18n>Division}';
  SoldToParty                @title: '{i18n>SoldToParty}' @Common.Text: SoldToPartyName @Common.TextArrangement: #TextFirst
                             @Common.ValueList: { CollectionPath: 'Customers', SearchSupported: true, Parameters: [
                               { $Type: 'Common.ValueListParameterInOut', LocalDataProperty: SoldToParty, ValueListProperty: 'Customer' },
                               { $Type: 'Common.ValueListParameterDisplayOnly', ValueListProperty: 'Name' }] };
  SoldToPartyName            @title: '{i18n>SoldToPartyName}';
  ShipToParty                @title: '{i18n>ShipToParty}' @Common.Text: ShipToPartyName;
  BillToParty                @title: '{i18n>BillToParty}' @Common.Text: BillToPartyName;
  PurchaseOrderByCustomer    @title: '{i18n>CustomerPO}';
  SalesOrderDate             @title: '{i18n>OrderDate}';
  RequestedDeliveryDate      @title: '{i18n>ReqDeliveryDate}';
  TotalNetAmount             @title: '{i18n>NetValue}' @Measures.ISOCurrency: TransactionCurrency;
  OpenNetAmount              @title: '{i18n>OpenOrderValue}' @Measures.ISOCurrency: TransactionCurrency;
  OverallSDProcessStatus     @title: '{i18n>OverallStatus}' @Common.Text: OverallSDProcessStatusText @Common.TextArrangement: #TextOnly
                             @Common.ValueListWithFixedValues
                             @Common.ValueList: { CollectionPath: 'OverallStatusCodes', Parameters: [
                               { $Type: 'Common.ValueListParameterInOut', LocalDataProperty: OverallSDProcessStatus, ValueListProperty: 'code' },
                               { $Type: 'Common.ValueListParameterDisplayOnly', ValueListProperty: 'name' }] };
  OverallDeliveryStatus      @title: '{i18n>DeliveryStatus}' @Common.Text: OverallDeliveryStatusText @Common.TextArrangement: #TextOnly;
  TotalCreditCheckStatus     @title: '{i18n>CreditStatus}' @Common.Text: TotalCreditCheckStatusText @Common.TextArrangement: #TextOnly
                             @Common.ValueListWithFixedValues
                             @Common.ValueList: { CollectionPath: 'CreditStatusCodes', Parameters: [
                               { $Type: 'Common.ValueListParameterInOut', LocalDataProperty: TotalCreditCheckStatus, ValueListProperty: 'code' },
                               { $Type: 'Common.ValueListParameterDisplayOnly', ValueListProperty: 'name' }] };
  HeaderBlockSummary         @title: '{i18n>Blocks}';
  CustomerPaymentTerms       @title: '{i18n>PaymentTerms}';
  IncotermsClassification    @title: '{i18n>Incoterms}';
  IncotermsLocation1         @title: '{i18n>IncotermsLocation}';
  IsEscalated                @title: '{i18n>Escalated}';
  TargetDispatchDate         @title: '{i18n>TargetDispatchDate}';
  FulfillmentNotes           @title: '{i18n>FulfillmentNotes}' @UI.MultiLineText;
  LastUpdatedBy              @title: '{i18n>LastUpdatedBy}';
  LastUpdatedAt              @title: '{i18n>LastUpdatedAt}';
  CreditBlockedCount         @title: '{i18n>CreditBlockedOrders}';
  OverdueCount               @title: '{i18n>OverdueDeliveries}';
  CanEdit                    @UI.Hidden;
  OverallCriticality         @UI.Hidden;
  CreditCriticality          @UI.Hidden;
  DeliveryCriticality        @UI.Hidden;
  RequestedDeliveryDateCriticality @UI.Hidden;
  IsOverdue                  @UI.Hidden;
};

// ---------------------------------------------------------------- filter bar (FR-01)
annotate service.SalesOrders with @(
  Capabilities.FilterRestrictions.RequiredProperties: [SalesOrganization, SalesOrderDate],
  UI.SelectionFields: [
    SalesOrganization, DistributionChannel, SalesOrder, SalesOrderType, SoldToParty,
    PurchaseOrderByCustomer, SalesOrderDate, RequestedDeliveryDate, OverallSDProcessStatus,
    TotalCreditCheckStatus, IsEscalated
  ]
);

// ---------------------------------------------------------------- list report (FR-03, FR-07)
annotate service.SalesOrders with @(
  UI.LineItem: [
    { $Type: 'UI.DataField', Value: SalesOrder, ![@HTML5.CssDefaults]: { width: '9rem' } },
    { $Type: 'UI.DataField', Value: SalesOrderType },
    { $Type: 'UI.DataField', Value: SoldToParty },
    { $Type: 'UI.DataField', Value: PurchaseOrderByCustomer },
    { $Type: 'UI.DataField', Value: SalesOrderDate },
    { $Type: 'UI.DataField', Value: RequestedDeliveryDate, Criticality: RequestedDeliveryDateCriticality },
    { $Type: 'UI.DataField', Value: TotalNetAmount },
    { $Type: 'UI.DataField', Value: OverallSDProcessStatus, Criticality: OverallCriticality },
    { $Type: 'UI.DataField', Value: OverallDeliveryStatus,  Criticality: DeliveryCriticality },
    { $Type: 'UI.DataField', Value: TotalCreditCheckStatus, Criticality: CreditCriticality, CriticalityRepresentation: #WithIcon },
    { $Type: 'UI.DataField', Value: HeaderBlockSummary },
    { $Type: 'UI.DataField', Value: IsEscalated }
  ],
  UI.PresentationVariant: {
    SortOrder: [{ Property: SalesOrder, Descending: true }],
    Visualizations: ['@UI.LineItem']
  }
);

// ---------------------------------------------------------------- KPI cards (FR-02) over $apply aggregates
annotate service.SalesOrders with @(
  Aggregation.ApplySupported: {
    Transformations: ['aggregate', 'filter'],
    AggregatableProperties: [
      { Property: TotalNetAmount }, { Property: OpenNetAmount },
      { Property: CreditBlockedCount }, { Property: OverdueCount }
    ]
  },
  Analytics.AggregatedProperty #TotalOrderValue: {
    Name: 'TotalOrderValue', AggregationMethod: 'sum', AggregatableProperty: TotalNetAmount, ![@Common.Label]: '{i18n>TotalOrderValue}'
  },
  Analytics.AggregatedProperty #OpenOrderValue: {
    Name: 'OpenOrderValue', AggregationMethod: 'sum', AggregatableProperty: OpenNetAmount, ![@Common.Label]: '{i18n>OpenOrderValue}'
  },
  Analytics.AggregatedProperty #CreditBlockedOrders: {
    Name: 'CreditBlockedOrders', AggregationMethod: 'sum', AggregatableProperty: CreditBlockedCount, ![@Common.Label]: '{i18n>CreditBlockedOrders}'
  },
  Analytics.AggregatedProperty #OverdueDeliveries: {
    Name: 'OverdueDeliveries', AggregationMethod: 'sum', AggregatableProperty: OverdueCount, ![@Common.Label]: '{i18n>OverdueDeliveries}'
  },
  UI.SelectionVariant #TotalOrderValue: { Text: '{i18n>TotalOrderValue}', SelectOptions: [] },
  UI.DataPoint #TotalOrderValue: { Title: '{i18n>TotalOrderValue}', Value: { $edmJson: { $Path: '@com.sap.vocabularies.Analytics.v1.AggregatedProperty#TotalOrderValue/Name' } } },
  UI.KPI #TotalOrderValue: {
    ID: 'TotalOrderValue', ShortDescription: '{i18n>TotalOrderValue}',
    SelectionVariant: ![@UI.SelectionVariant#TotalOrderValue],
    DataPoint: ![@UI.DataPoint#TotalOrderValue],
    Detail: { DefaultPresentationVariant: { Visualizations: ['@UI.Chart'] } }
  },
  UI.SelectionVariant #OpenOrderValue: { Text: '{i18n>OpenOrderValue}', SelectOptions: [] },
  UI.DataPoint #OpenOrderValue: { Title: '{i18n>OpenOrderValue}', Value: { $edmJson: { $Path: '@com.sap.vocabularies.Analytics.v1.AggregatedProperty#OpenOrderValue/Name' } } },
  UI.KPI #OpenOrderValue: {
    ID: 'OpenOrderValue', ShortDescription: '{i18n>OpenOrderValue}',
    SelectionVariant: ![@UI.SelectionVariant#OpenOrderValue],
    DataPoint: ![@UI.DataPoint#OpenOrderValue],
    Detail: { DefaultPresentationVariant: { Visualizations: ['@UI.Chart'] } }
  },
  UI.SelectionVariant #CreditBlockedOrders: { Text: '{i18n>CreditBlockedOrders}', SelectOptions: [] },
  UI.DataPoint #CreditBlockedOrders: { Title: '{i18n>CreditBlockedOrders}', Value: { $edmJson: { $Path: '@com.sap.vocabularies.Analytics.v1.AggregatedProperty#CreditBlockedOrders/Name' } }, CriticalityCalculation: { ImprovementDirection: #Minimize, ToleranceRangeHighValue: 1, DeviationRangeHighValue: 5 } },
  UI.KPI #CreditBlockedOrders: {
    ID: 'CreditBlockedOrders', ShortDescription: '{i18n>CreditBlockedOrders}',
    SelectionVariant: ![@UI.SelectionVariant#CreditBlockedOrders],
    DataPoint: ![@UI.DataPoint#CreditBlockedOrders],
    Detail: { DefaultPresentationVariant: { Visualizations: ['@UI.Chart'] } }
  },
  UI.SelectionVariant #OverdueDeliveries: { Text: '{i18n>OverdueDeliveries}', SelectOptions: [] },
  UI.DataPoint #OverdueDeliveries: { Title: '{i18n>OverdueDeliveries}', Value: { $edmJson: { $Path: '@com.sap.vocabularies.Analytics.v1.AggregatedProperty#OverdueDeliveries/Name' } }, CriticalityCalculation: { ImprovementDirection: #Minimize, ToleranceRangeHighValue: 3, DeviationRangeHighValue: 10 } },
  UI.KPI #OverdueDeliveries: {
    ID: 'OverdueDeliveries', ShortDescription: '{i18n>OverdueDeliveries}',
    SelectionVariant: ![@UI.SelectionVariant#OverdueDeliveries],
    DataPoint: ![@UI.DataPoint#OverdueDeliveries],
    Detail: { DefaultPresentationVariant: { Visualizations: ['@UI.Chart'] } }
  },
  UI.Chart: { Title: '', ChartType: #Column, Dimensions: [SalesOrganization], DynamicMeasures: [{ $edmJson: { $AnnotationPath: '@com.sap.vocabularies.Analytics.v1.AggregatedProperty#TotalOrderValue' } }] }
);

// ---------------------------------------------------------------- object page (FR-04, FR-06)
annotate service.SalesOrders with @(
  UI.HeaderFacets: [
    { $Type: 'UI.ReferenceFacet', Target: '@UI.DataPoint#NetValue' },
    { $Type: 'UI.ReferenceFacet', Target: '@UI.DataPoint#OverallStatus' },
    { $Type: 'UI.ReferenceFacet', Target: '@UI.DataPoint#CreditStatus' },
    { $Type: 'UI.ReferenceFacet', Target: '@UI.DataPoint#Escalated' }
  ],
  UI.DataPoint #NetValue:      { Value: TotalNetAmount, Title: '{i18n>NetValue}' },
  UI.DataPoint #OverallStatus: { Value: OverallSDProcessStatus, Title: '{i18n>OverallStatus}', Criticality: OverallCriticality },
  UI.DataPoint #CreditStatus:  { Value: TotalCreditCheckStatus, Title: '{i18n>CreditStatus}', Criticality: CreditCriticality },
  UI.DataPoint #Escalated:     { Value: IsEscalated, Title: '{i18n>Escalated}' },

  UI.Facets: [
    { $Type: 'UI.CollectionFacet', ID: 'General', Label: '{i18n>GeneralPartner}', Facets: [
      { $Type: 'UI.ReferenceFacet', ID: 'SalesArea',  Label: '{i18n>SalesArea}',  Target: '@UI.FieldGroup#SalesArea' },
      { $Type: 'UI.ReferenceFacet', ID: 'Partners',   Label: '{i18n>Partners}',   Target: '@UI.FieldGroup#Partners' },
      { $Type: 'UI.ReferenceFacet', ID: 'Terms',      Label: '{i18n>Terms}',      Target: '@UI.FieldGroup#Terms' }
    ]},
    { $Type: 'UI.ReferenceFacet', ID: 'Fulfillment', Label: '{i18n>FulfillmentEscalation}', Target: '@UI.FieldGroup#Fulfillment' },
    { $Type: 'UI.ReferenceFacet', ID: 'Items', Label: '{i18n>Items}', Target: 'Items/@UI.LineItem' }
  ],
  UI.FieldGroup #SalesArea: { Data: [
    { Value: SalesOrganization }, { Value: DistributionChannel }, { Value: OrganizationDivision },
    { Value: SalesOrderType }, { Value: PurchaseOrderByCustomer }, { Value: SalesOrderDate }, { Value: RequestedDeliveryDate } ] },
  UI.FieldGroup #Partners: { Data: [ { Value: SoldToParty }, { Value: ShipToParty }, { Value: BillToParty } ] },
  UI.FieldGroup #Terms: { Data: [
    { Value: CustomerPaymentTerms }, { Value: IncotermsClassification }, { Value: IncotermsLocation1 },
    { Value: OverallDeliveryStatus, Criticality: DeliveryCriticality }, { Value: HeaderBlockSummary } ] },
  UI.FieldGroup #Fulfillment: { Data: [
    { Value: IsEscalated }, { Value: TargetDispatchDate }, { Value: FulfillmentNotes },
    { Value: LastUpdatedBy }, { Value: LastUpdatedAt },
    { $Type: 'UI.DataFieldForAction', Action: 'SalesOrderReportService.updateFulfillment', Label: '{i18n>EditFulfillment}', ![@UI.Importance]: #High },
    { $Type: 'UI.DataFieldForAction', Action: 'SalesOrderReportService.toggleEscalation', Label: '{i18n>ToggleEscalation}' } ] }
);

// action availability follows the user's role (hidden for read-only viewers, TC-06)
annotate service.SalesOrders actions {
  updateFulfillment @Core.OperationAvailable: { $edmJson: { $Path: 'in/CanEdit' } };
  toggleEscalation  @Core.OperationAvailable: { $edmJson: { $Path: 'in/CanEdit' } };
};
annotate service.SalesOrders actions {
  updateFulfillment(IsEscalated @title: '{i18n>Escalated}', TargetDispatchDate @title: '{i18n>TargetDispatchDate}',
                    FulfillmentNotes @title: '{i18n>FulfillmentNotes}' @UI.MultiLineText, LastUpdatedAt @UI.Hidden);
  toggleEscalation(notes @title: '{i18n>FulfillmentNotes}' @UI.MultiLineText);
};

// ---------------------------------------------------------------- item table (FR-05)
annotate service.SalesOrderItems with @(
  Common.SemanticKey: [SalesOrderItem],
  UI.HeaderInfo: { TypeName: '{i18n>Item}', TypeNamePlural: '{i18n>Items}', Title: { Value: SalesOrderItem } },
  UI.LineItem: [
    { Value: SalesOrderItem },
    { Value: Material },
    { Value: SalesOrderItemText },
    { Value: Plant },
    { Value: RequestedQuantity },
    { Value: DeliveredQuantity },
    { Value: OpenQuantity, Criticality: Criticality },
    { $Type: 'UI.DataFieldForAnnotation', Target: '@UI.DataPoint#Fulfillment', Label: '{i18n>FulfillmentPct}' },
    { Value: NetAmount },
    { Value: ItemBlockSummary },
    { Value: SDProcessStatus, Criticality: Criticality }
  ],
  UI.DataPoint #Fulfillment: { Value: FulfillmentPct, Title: '{i18n>FulfillmentPct}', TargetValue: 100, Visualization: #Progress }
) {
  SalesOrderItem         @title: '{i18n>ItemNo}' @Common.IsDigitSequence;
  Material               @title: '{i18n>Material}';
  SalesOrderItemText     @title: '{i18n>MaterialText}';
  Plant                  @title: '{i18n>Plant}';
  RequestedQuantity      @title: '{i18n>RequestedQty}' @Measures.Unit: RequestedQuantityUnit;
  DeliveredQuantity      @title: '{i18n>DeliveredQty}' @Measures.Unit: RequestedQuantityUnit;
  OpenQuantity           @title: '{i18n>OpenQty}'      @Measures.Unit: RequestedQuantityUnit;
  FulfillmentPct         @title: '{i18n>FulfillmentPct}';
  NetAmount              @title: '{i18n>NetValue}' @Measures.ISOCurrency: TransactionCurrency;
  ItemBlockSummary       @title: '{i18n>Blocks}';
  SDProcessStatus        @title: '{i18n>Status}' @Common.Text: SDProcessStatusText @Common.TextArrangement: #TextOnly;
  Criticality            @UI.Hidden;
  IsRejected             @UI.Hidden;
};

// value-help entities
annotate service.SalesOrganizations with { SalesOrganization @title: '{i18n>SalesOrganization}'; Name @title: '{i18n>Name}' };
annotate service.DistributionChannels with { DistributionChannel @title: '{i18n>DistributionChannel}'; Name @title: '{i18n>Name}' };
annotate service.SalesOrderTypes with { SalesOrderType @title: '{i18n>OrderType}'; Name @title: '{i18n>Name}' };
annotate service.Customers with { Customer @title: '{i18n>SoldToParty}'; Name @title: '{i18n>Name}' };
annotate service.OverallStatusCodes with { code @title: '{i18n>Status}'; name @title: '{i18n>Name}' };
annotate service.CreditStatusCodes with { code @title: '{i18n>Status}'; name @title: '{i18n>Name}' };
