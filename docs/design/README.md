# Wireframes

Lo-fi wireframes: layout, content and states only. Visual design comes from the design system (FO-020).

| Screen                                       | File                                 | Owner     | Used by                        |
| -------------------------------------------- | ------------------------------------ | --------- | ------------------------------ |
| Work order list (dispatcher, admin)          | [order-list.svg](order-list.svg)     | Alexander | FO-018                         |
| Work order detail                            | [order-detail.svg](order-detail.svg) | Alexander | FO-033, FO-041, FO-042, FO-044 |
| My orders (technician, mobile)               | [my-orders.svg](my-orders.svg)       | Alexander | FO-043                         |
| Landing, customers, machine, portal, members | –                                    | Basse     | FO-006b                        |

![Work order list](order-list.svg)
![Work order detail](order-detail.svg)
![My orders](my-orders.svg)

## Open questions for refinement

- The data model has `priority` and `scheduledFor` on work orders and `address` on customers, but the wireframes do not show priority or planned date yet. Add them to the list and detail before FO-018 and FO-033.
- Should the list show "assigned to me" as the default filter for dispatchers who also do field work?
